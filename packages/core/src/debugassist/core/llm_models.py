"""Model capabilities and prices for the configured LLM provider, so the LLM layer adapts to the model.

OpenRouter publishes both per model (core.openrouter). GroqCloud's /models lists context windows only,
so capabilities come from its docs (checked 2026-10-04: tool use; strict structured outputs for
gpt-oss-120b/20b and qwen3.8-27b, not combinable with tools in one request; `reasoning_effort` for
gpt-oss). Groq prices are 0 for the free plan; on a paid plan set LLM_PRICE_IN/OUT_PER_MTOK.

Gemini's come from its pricing and OpenAI-compatibility pages (checked 2026-12-25; prices are the paid tier's from
2027-01-01, so 3.8 Flash is overstated until then). Cache writes, billed from 2027-01-12, are not modelled. On the
free tier set both LLM_PRICE_* to 0.
"""

from __future__ import annotations

from debugassist.core.openrouter import ModelInfo
from debugassist.core.openrouter import model_info as openrouter_model_info
from debugassist.core.settings import LLMProvider, get_settings

_STRUCTURED = ["tools", "tool_choice", "structured_outputs", "response_format", "max_tokens"]
GROQ_MODELS: dict[str, ModelInfo] = {
    "openai/gpt-oss-120b": ModelInfo(
        id="openai/gpt-oss-120b",
        supported_parameters=[*_STRUCTURED, "reasoning_effort"],
        context_length=131_072,
    ),
    "openai/gpt-oss-20b": ModelInfo(
        id="openai/gpt-oss-20b",
        supported_parameters=[*_STRUCTURED, "reasoning_effort"],
        context_length=131_072,
    ),
    "qwen/qwen3.8-27b": ModelInfo(
        id="qwen/qwen3.8-27b", supported_parameters=_STRUCTURED, context_length=131_072
    ),
}


def _gemini(model: str, price_in: float, price_out: float, cache_read: float) -> ModelInfo:
    return ModelInfo(
        id=model,
        supported_parameters=[*_STRUCTURED, "reasoning_effort"],
        price_in_per_mtok=price_in,
        price_out_per_mtok=price_out,
        price_cache_read_per_mtok=cache_read,
        context_length=1_048_576,
    )


GEMINI_MODELS: dict[str, ModelInfo] = {
    m.id: m
    for m in (
        _gemini("gemini-4-carbon", 4.0, 20.0, 0.20),
        _gemini("gemini-4-neon", 3.0, 15.0, 0.15),
        _gemini("gemini-4-hydrogen", 1.5, 7.5, 0.075),
        _gemini("gemini-helium", 1.5, 7.5, 0.075),
        _gemini("gemini-3.8-flash", 1.5, 7.5, 0.15),
        _gemini("gemini-3.5-flash-lite", 0.30, 2.50, 0.03),
    )
}


def _unknown_gemini(model: str) -> ModelInfo:
    """Conservative capabilities at the dearest listed price, so the cost cap never reads an unknown as free."""
    dearest = GEMINI_MODELS["gemini-4-carbon"]
    return ModelInfo(
        id=model,
        supported_parameters=["tools", "max_tokens"],
        price_in_per_mtok=dearest.price_in_per_mtok,
        price_out_per_mtok=dearest.price_out_per_mtok,
    )


def billed_output_tokens(prompt: int | None, completion: int | None, total: int | None) -> int:
    """Output tokens as billed. Gemini can leave thinking tokens out of `completion_tokens` and count them only in
    `total_tokens`; for other providers total = prompt + completion, so this changes nothing."""
    return max(completion or 0, (total or 0) - (prompt or 0))


def model_info(model: str, provider: LLMProvider) -> ModelInfo:
    if provider == "groq":
        info = GROQ_MODELS.get(model) or ModelInfo(id=model, supported_parameters=["tools", "max_tokens"])
    elif provider == "gemini":
        info = GEMINI_MODELS.get(model) or _unknown_gemini(model)
    else:
        info = openrouter_model_info(model)
    if get_settings().llm_structured_outputs is False:
        drop = {"structured_outputs", "response_format"}
        info = info.model_copy(
            update={"supported_parameters": [p for p in info.supported_parameters if p not in drop]}
        )
    return info
