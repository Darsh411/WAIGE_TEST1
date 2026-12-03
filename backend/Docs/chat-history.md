# Chat History

How the assistant remembers conversations, where they are stored, and what
happens when an employee hits the 10-conversation limit.

- **Database**: PostgreSQL — the existing `payazzureuat` database on
  `192.168.22.20:5432`, connected as the `rv_global` role.
- **Table**: `uat3.tbl_rv_global` — **the only table this feature touches.**
- **Kept per employee**: the **10 most recent conversations**. This is the only
  limit — see [below](#what-happens-at-10-conversations-per-employee).
- **Switch**: `CHAT_HISTORY_ENABLED` in [.env](../.env). With it off, the
  assistant works exactly as before and never opens a database connection.

## What it does

Before this, a conversation lived only in the browser tab — refresh the page and
it was gone. Now every completed exchange is written to the database, so an
employee can close the browser, come back tomorrow, reopen a past conversation,
and carry on where they left off. The assistant reads that stored conversation
back on each message, which is how it knows what "and what about last month?"
refers to.

## Where a conversation is stored

**One row per conversation**, not one row per message. All the messages live in a
single `turns` JSON column on that row.

| Column | Holds |
|---|---|
| `employee_id` | who owns it |
| `conversation_id` | the thread's id (a UUID) |
| `title` | the opening question, used as the label in the list |
| `turns` | every message in the thread, as JSON |
| `turn_count` | how many messages are in `turns` |
| `created_at` / `updated_at` | first and last activity |

`employee_id` + `conversation_id` together are the primary key, **employee
first**. That ordering is the security model: a lookup always includes the
employee id, so asking for someone else's conversation id simply matches zero
rows. There is no separate permission check that someone could forget to write.

## The flow

### Sending a message

1. The employee types a question. The browser posts it to
   `POST /agent/v1/assistant/chat` with the conversation id — or with no id at
   all, if this is a new conversation.
2. The backend reads the employee id from the login token. It is never taken
   from the request body, so nobody can ask for another employee's data.
3. **If an id was sent**, the backend checks that this employee owns it. If not,
   it quietly starts a brand-new conversation instead of returning an error.
4. The backend loads that conversation's stored messages from the database and
   hands them to the AI along with the new question. This is how follow-up
   questions keep their context.
5. The answer streams back to the screen.
6. **After** the answer has been delivered, the exchange is written to the
   database. This ordering matters: the save never delays the reply.

The browser sends only the question and the conversation id — never a
transcript. The history the AI sees always comes from the database, so it cannot
be faked by tampering with the request.

### Reopening a past conversation

The panel on the left lists the employee's saved conversations, newest first
(`GET /agent/v1/assistant/conversations`). Clicking one loads its full
transcript (`GET /agent/v1/assistant/conversations/:id`) and redraws the
messages, including any charts and tables from the original answers. The next
question then continues that thread.

### Deleting

An employee can delete one conversation or all of them. Deletes are scoped to
the employee, so nobody can delete anyone else's.

## What happens at 10 conversations per employee

Nothing breaks and nothing is refused — the **oldest conversation is
automatically deleted** to make room.

The trim runs only when a *new* conversation is created, not on every message.
So the moment an employee starts their 11th conversation, the one they touched
least recently is removed, and they are back to 10. "Oldest" means least
recently active, by `updated_at` — so an old conversation that is still being
used will not be dropped.

Being pushed out is permanent — there is no archive or undo.

This cap is the only limit. A conversation keeps every message it has ever had,
questions and answers are stored in full, and charts and tables are stored at
full size. Since the whole thread is sent to the AI on each message, a very long
conversation costs more per message; if one ever grows past the model's context
window, the employee starts a new chat.

## What gets stored

The transcript holds the answers as given, salary figures included — that is the
point of being able to reread a conversation. Two things are handled specially:

- **Identity numbers are masked** (PAN, Aadhaar, IFSC) before writing, because an
  employee can type one into the chat box. Sensitive fields from the data API
  (bank account and similar) are already stripped before they reach the AI, so
  they never enter a transcript either.
- **The conversation's title is cut to 118 characters**, because `title` is a
  `varchar(120)` column. This affects only the label in the list, never the
  messages.

## If the database is unavailable

The assistant keeps working. Every history operation is written to fail quietly:

- A failed read means the AI answers without memory of earlier messages — it
  still answers.
- A failed write means that exchange is not saved. The employee still gets the
  reply.
- The history panel hides itself rather than showing an error.
- After several consecutive failures the backend stops retrying for a minute, so
  a database outage cannot slow down chat.

Health is visible at `GET /agent/ready` under `checks.conversationHistory`.
Readiness deliberately does **not** depend on it — a database blip should not
pull a working assistant out of service.

## Configuration

All in [.env](../.env). Only the first line is needed to turn the feature on or
off; the rest have working defaults.

```
CHAT_HISTORY_ENABLED=true

DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD
DB_SCHEMA=uat3
DB_TABLE=tbl_rv_global

CHAT_MAX_THREADS_PER_EMPLOYEE=10
CHAT_PERSIST_ARTIFACTS=true      # store charts/tables so a reopened thread looks the same
```

History stays off unless `CHAT_HISTORY_ENABLED=true` **and** all four `DB_*`
credentials are present — a half-configured environment runs without history
rather than erroring.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/agent/v1/assistant/chat` | ask a question; the exchange is saved automatically |
| GET | `/agent/v1/assistant/conversations` | list this employee's 10 most recent |
| GET | `/agent/v1/assistant/conversations/:id` | load one conversation's messages |
| DELETE | `/agent/v1/assistant/conversations/:id` | delete one |
| DELETE | `/agent/v1/assistant/conversations` | delete all |

There is no separate "save" endpoint. Saving is part of answering, so the stored
transcript is always the one the assistant actually produced.

## Where the code lives

| File | Role |
|---|---|
| [src/services/conversation-store.ts](../src/services/conversation-store.ts) | all SQL, reads and writes |
| [src/db/pool.ts](../src/db/pool.ts) | database connection |
| [src/routes/conversations.ts](../src/routes/conversations.ts) | list / load / delete endpoints |
| [src/routes/chat.ts](../src/routes/chat.ts) | chat endpoint, ownership check |
| [src/ai/orchestrator.ts](../src/ai/orchestrator.ts) | loads history, saves the exchange |
| [src/services/conversation-serialize.ts](../src/services/conversation-serialize.ts) | builds the stored turn; redacts identity numbers |
| [frontend/src/components/assistant/ThreadList.tsx](../../frontend/src/components/assistant/ThreadList.tsx) | the conversation list UI |
