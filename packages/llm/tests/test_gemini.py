"""Gemini over its OpenAI-compatible endpoint. The response shape (signature in `extra_content`, thinking tokens only
in `total_tokens`) follows Google's docs and published responses; the `live` tests check it against the real API."""

from __future__ import annotations

import json
import os
from typing import Any, cast

import httpx
import pytest
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from pydantic import BaseModel, SecretStr

from debugassist.core import ablation
from debugassist.core.llm_models import billed_output_tokens, model_info
from debugassist.core.settings import Settings
from debugassist.decisions.backends.llm import LLMDecider, extra_body
from debugassist.decisions.schema import ClefRequest
from debugassist.llm import chat
from debugassist.llm.gemini import SIGNATURES, GeminiChat
from debugassist.llm.runner import is_daily_quota


def _settings(**kw: object) -> Settings:
    return Settings(gemini_api_key=SecretStr("g"), _env_file=None, **kw)  # pyright: ignore[reportCallIssue,reportArgumentType]


@tool
def read_file(path: str) -> str:
    """Read a file."""
    return "x = 41"


def _call(id_: str, path: str, signature: str | None) -> dict[str, Any]:
    call: dict[str, Any] = {
        "id": id_,
        "type": "function",
        "function": {"name": "read_file", "arguments": json.dumps({"path": path})},
    }
    return call | ({"extra_content": {"google": {"thought_signature": signature}}} if signature else {})


def _reply(message: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": "r",
        "object": "chat.completion",
        "created": 1,
        "model": "gemini-4-hydrogen",
        "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", **message}}],
        "usage": {"prompt_tokens": 116, "completion_tokens": 28, "total_tokens": 660},
    }


def _wire(monkeypatch: pytest.MonkeyPatch, replies: list[dict[str, Any]]) -> tuple[GeminiChat, list[Any]]:
    sent: list[Any] = []

    def handle(request: httpx.Request) -> httpx.Response:
        assert str(request.url) == "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
        sent.append(json.loads(request.content))
        return httpx.Response(200, json=replies[len(sent) - 1])

    model = chat.chat_model("high", _settings())
    assert isinstance(model, GeminiChat)
    client = httpx.Client(transport=httpx.MockTransport(handle))
    return model.model_copy(
        update={"client": model.root_client.with_options(http_client=client).chat.completions}
    ), sent


def test_a_gemini_key_alone_selects_gemini() -> None:
    s = _settings()
    assert s.provider() == "gemini" and s.model() == "gemini-4-hydrogen"
    assert s.request_token_budget() is None and s.max_output_tokens() == 16_000
    assert (
        _settings(open_router_api_key=SecretStr("o")).provider() == "openrouter"
    )  # existing setups are unchanged
    assert _settings(open_router_api_key=SecretStr("o"), llm_provider="gemini").provider() == "gemini"


def test_tool_call_signatures_go_back_on_the_next_turn(monkeypatch: pytest.MonkeyPatch) -> None:
    first = _reply({"content": None, "tool_calls": [_call("c1", "a.py", "SIG"), _call("c2", "b.py", None)]})
    model, sent = _wire(monkeypatch, [first, _reply({"content": "x is 41"})])
    agent = cast(Any, model).bind_tools([read_file])
    history: list[BaseMessage] = [HumanMessage("What is x?")]
    ai = agent.invoke(history)
    assert isinstance(ai, AIMessage) and [c["id"] for c in ai.tool_calls] == ["c1", "c2"]
    ai = ai.model_copy(update={"content": ""})  # what the runner's middleware does to messages
    history += [ai, ToolMessage("x = 41", tool_call_id="c1"), ToolMessage("y = 1", tool_call_id="c2")]
    agent.invoke(history)
    calls = sent[1]["messages"][1]["tool_calls"]
    assert calls[0]["extra_content"] == {"google": {"thought_signature": "SIG"}}
    assert "extra_content" not in calls[1]
    assert sent[1]["reasoning_effort"] == "high" and "provider" not in sent[1]


def test_thinking_tokens_count_as_output(monkeypatch: pytest.MonkeyPatch) -> None:
    model, _ = _wire(monkeypatch, [_reply({"content": "ok"})])
    usage = model.invoke("hi").usage_metadata
    assert usage and (usage["input_tokens"], usage["output_tokens"]) == (116, 544)
    assert billed_output_tokens(100, 50, 150) == 50  # other providers: unchanged
    assert billed_output_tokens(100, 50, None) == 50


def test_request_fields_and_prices(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ablation, "llm_seed", lambda: 7)
    assert chat.chat_model("low", _settings()).seed is None
    assert extra_body("gemini", [], "low") == {"reasoning_effort": "low"}
    assert chat.cost_usd(1_000_000, 1_000_000, _settings()) == pytest.approx(9.0)
    assert chat.cost_usd(1_000_000, 0, _settings(), cached_tokens=1_000_000) == pytest.approx(0.075)
    new = model_info("gemini-9-unreleased", "gemini")
    assert not new.structured_outputs and new.price_out_per_mtok == 20.0  # never mistaken for free


def test_a_daily_quota_error_is_not_retried() -> None:
    assert is_daily_quota("quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier")
    assert not is_daily_quota("quotaId: GenerateRequestsPerMinutePerProjectPerModel-FreeTier")


@pytest.mark.live
@pytest.mark.skipif(os.environ.get("DA_LIVE_TESTS") != "1", reason="set DA_LIVE_TESTS=1")
def test_live_tool_loop_and_structured_output() -> None:
    s = Settings(llm_provider="gemini")
    if s.gemini_api_key is None:
        pytest.skip("GEMINI_API_KEY is not set")

    class Answer(BaseModel):
        x: int

    model = chat.chat_model("low", s)
    agent = cast(Any, model).bind_tools([read_file])
    history: list[BaseMessage] = [HumanMessage("Read a.py with the tool, then say what x is.")]
    ai = agent.invoke(history)
    assert isinstance(ai, AIMessage) and ai.tool_calls and ai.additional_kwargs.get(SIGNATURES)
    history += [ai, *(ToolMessage("x = 41", tool_call_id=c["id"]) for c in ai.tool_calls)]
    assert "41" in str(agent.invoke(history).content)
    out: Any = (
        cast(Any, model).with_structured_output(Answer, method="json_schema").invoke("x = 41. What is x?")
    )
    assert out == Answer(x=41)


@pytest.mark.live
@pytest.mark.skipif(os.environ.get("DA_LIVE_TESTS") != "1", reason="set DA_LIVE_TESTS=1")
async def test_live_decision() -> None:
    s = Settings(llm_provider="gemini")
    if s.gemini_api_key is None:
        pytest.skip("GEMINI_API_KEY is not set")
    request = ClefRequest.model_validate(
        {
            "model": "clef",
            "state": {"crash": "TypeError in our src/pay/total.ts:12 on every checkout"},
            "questions": {
                "needs_code_change": {
                    "type": "noul",
                    "instructions": "Does fixing this require a code change in our app?",
                },
                "category": {
                    "type": "choice",
                    "instructions": "Most likely category of the root cause.",
                    "criteria": {"own_code": "bug in our code", "network": "network failure"},
                },
            },
        }
    )
    decider = LLMDecider.from_settings(s)
    try:
        response = await decider.run(request)  # validates every answer against its question
    finally:
        await decider.aclose()
    print(json.dumps(response.model_dump(mode="json")), decider.cost_usd(response))
    assert set(response.answers) == {"needs_code_change", "category"} and response.usage.output_tokens > 0
