"""ChatOpenAI for Gemini's OpenAI-compatible endpoint, which differs from the others in two ways.

* Thought signatures. Gemini 3 and later attach an opaque signature to a tool call
  (`tool_calls[].extra_content.google.thought_signature`) and answer 400 when the next turn sends the call back
  without it. LangChain keeps only the standard fields, so every agent would fail on its second turn. The
  signatures travel in the message's `additional_kwargs` and go back on the wire.
* Thinking tokens. They are billed as output, but `completion_tokens` can leave them out and only `total_tokens`
  count them, so usage (and the cost cap that reads it) would be too low.
"""

from __future__ import annotations

from typing import Any, cast, override

import openai
from langchain_core.language_models import LanguageModelInput
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatResult
from langchain_openai import ChatOpenAI

from debugassist.core.llm_models import billed_output_tokens

SIGNATURES = "gemini_tool_call_extras"  # additional_kwargs key: {tool call id: extra_content}


class GeminiChat(ChatOpenAI):
    @override
    def _create_chat_result(  # pyright: ignore[reportUnknownMemberType]
        self, response: dict[str, Any] | openai.BaseModel, generation_info: dict[str, Any] | None = None
    ) -> ChatResult:
        result = super()._create_chat_result(response, generation_info)  # pyright: ignore[reportUnknownMemberType]
        raw = response if isinstance(response, dict) else response.model_dump(warnings=False)
        usage = cast(dict[str, Any], raw.get("usage") or {})
        for choice, generation in zip(raw.get("choices") or [], result.generations, strict=True):
            message = generation.message
            if not isinstance(message, AIMessage):
                continue
            calls = cast(list[dict[str, Any]], choice["message"].get("tool_calls") or [])
            if extras := {c["id"]: c["extra_content"] for c in calls if c.get("extra_content")}:
                message.additional_kwargs[SIGNATURES] = extras
            if message.usage_metadata:
                message.usage_metadata["output_tokens"] = billed_output_tokens(
                    usage.get("prompt_tokens"), usage.get("completion_tokens"), usage.get("total_tokens")
                )
        return result

    @override
    def _get_request_payload(  # pyright: ignore[reportUnknownMemberType]
        self, input_: LanguageModelInput, *, stop: list[str] | None = None, **kwargs: Any
    ) -> dict[str, Any]:
        payload = cast(
            dict[str, Any],
            super()._get_request_payload(input_, stop=stop, **kwargs),  # pyright: ignore[reportUnknownMemberType]
        )
        extras: dict[str, Any] = {}
        for message in self._convert_input(input_).to_messages():
            extras |= message.additional_kwargs.get(SIGNATURES) or {}
        for message in cast(list[dict[str, Any]], payload.get("messages") or []):
            for call in cast(list[dict[str, Any]], message.get("tool_calls") or []):
                if extra := extras.get(str(call.get("id"))):
                    call["extra_content"] = extra
        return payload
