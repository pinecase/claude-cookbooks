# Telegram <> Claude Cookbooks

Build a Telegram bot powered by Claude using the [python-telegram-bot](https://github.com/python-telegram-bot/python-telegram-bot) library and the [Anthropic Python SDK](https://github.com/anthropics/anthropic-sdk-python).

* The [Telegram Claude Bot Notebook](./telegram_claude_bot.ipynb) walks you through building an AI-powered Telegram bot that responds to messages with Claude, supports conversation history, and handles common Telegram bot patterns.

## Prerequisites

- A [Telegram Bot Token](https://core.telegram.org/bots#how-do-i-create-a-bot) (obtained via [@BotFather](https://t.me/botfather))
- An [Anthropic API Key](https://console.anthropic.com/settings/keys)

## Getting Started

1. **Create a Telegram bot** by messaging [@BotFather](https://t.me/botfather) on Telegram:
   - Send `/newbot` and follow the prompts
   - Save the bot token you receive

2. **Set up environment variables**:
   ```bash
   export ANTHROPIC_API_KEY="your-anthropic-api-key"
   export TELEGRAM_BOT_TOKEN="your-telegram-bot-token"
   ```

3. **Install dependencies**:
   ```bash
   pip install anthropic python-telegram-bot
   ```

4. **Run the notebook** or use the standalone script examples within it.

## More Resources

- [Telegram Bot API Documentation](https://core.telegram.org/bots/api)
- [python-telegram-bot Documentation](https://docs.python-telegram-bot.org/)
- [Anthropic API Documentation](https://docs.anthropic.com/)
- [Claude Model Overview](https://docs.anthropic.com/en/docs/about-claude/models)
