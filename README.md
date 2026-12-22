<p align="center">
  <a href="https://interaone.app">
    <img width="120" alt="InteraOne" src=".github/assets/interaone-logo.svg">
  </a>
</p>

<h2 align="center">InteraOne</h2>

<p align="center">
  <b>The open source, agentic alternative to Intercom & Zendesk</b>
  <br/>
  <sub>Intercom charges $0.99/resolution. Zendesk charges up to $2. We charge $0.</sub>
</p>

<p align="center">
  <a href="https://interaone.app">Website</a> ·
  <a href="https://doc.interaone.app">Docs</a> ·
  <a href="https://discord.gg/interaone">Discord</a> ·
  <a href="https://github.com/InteraOne/InteraOne/issues">Report Bug</a> ·
  <a href="https://github.com/InteraOne/InteraOne/issues">Request Feature</a>
</p>

<p align="center">
  <img src="https://img.shields.io/github/stars/InteraOne/InteraOne?style=social" alt="GitHub Stars">
  <img src="https://img.shields.io/github/forks/InteraOne/InteraOne?style=social" alt="GitHub Forks">
  <img src="https://img.shields.io/github/license/InteraOne/InteraOne" alt="License">
  <img src="https://img.shields.io/badge/latency-500ms-brightgreen" alt="500ms latency">
  <img src="https://img.shields.io/badge/self--hosted-one%20click-blue" alt="Self Hosted">
  <a href="https://composio.dev">
  <img src="https://img.shields.io/badge/Built%20with-Composio-blue" alt="Built with Composio">
</a>
</p>

<br/>

<p align="center">
  <img width="1536" height="890" alt="InteraOne Dashboard" src="https://github.com/user-attachments/assets/14643f55-0b22-4a35-a5ad-406d464ab0f9" />
</p>

<hr/>

## 🔗 Why InteraOne?

|  | **InteraOne** | **Intercom (Fin)** | **Zendesk** | **Chatwoot** |
|---|---|---|---|---|
| **Base price** | Free & open source | $29–$132/agent/mo | $55–$169/agent/mo | $0–$99/agent/mo |
| **AI resolution cost** | $0 — no per-resolution fee* | $0.99 / resolution | $1.50–$2.00 / resolution | AI credits capped, $20/1k overage |
| **Self-hosted** | ✅ One-click | ❌ | ❌ | ✅ (AI requires paid plan) |

*Pricing verified November 2026. Competitor pricing may vary by plan and billing cycle.*

<hr/>

<p align="center">
  <img width="1348" height="960" alt="interaone-integrations" src="https://github.com/user-attachments/assets/506ee8fb-b5c4-4058-91f4-e166b3ba9014" />
</p>


## 🚀 Quick One-Click Dev Setup

### 1. Fork the repository

Fork this repository to your GitHub account.

### 2. Clone your fork

```bash
git clone https://github.com/<your-username>/InteraOne.git
cd InteraOne
```

### 4. Start the development environment

```bash
make all
```

> Gateway, console, agent, worker, and launcher all spin up together.
>
> > Update the `.env` files as needed for your local setup.

<hr/>

## 🧱 Architecture

| App             | Role                                              |
| --------------- | ------------------------------------------------- |
| `apps/gateway`  | API gateway — routes and auth for all channels    |
| `apps/console`  | Admin dashboard for inbox, contacts, and settings |
| `apps/agent`    | The AI brain — LLM orchestration across providers |
| `apps/worker`   | Background jobs, queues, async processing         |
| `apps/launcher` | Embeddable widget for websites and products       |


## ❤️ Contributors

The humans behind InteraOne 🚀

<a href="https://github.com/InteraOne/InteraOne/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=InteraOne/InteraOne" />
</a>

## 📄 License

Distributed under the license in [LICENSE](./LICENSE).

## 🌟 Star Us!

If you find InteraOne useful, please consider giving us a star on GitHub! It helps us grow and reach more contributors.
