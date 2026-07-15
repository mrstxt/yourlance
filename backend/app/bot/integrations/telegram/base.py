from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class OutgoingTelegramMessage:
    chat_id: str
    text: str
    reply_to_message_id: str | None = None


class TelegramGateway(ABC):
    @abstractmethod
    async def send_message(self, message: OutgoingTelegramMessage) -> str:
        """Send a message and return the provider message id."""

