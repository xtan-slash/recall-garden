# Recall Garden

Recall Garden is a small, offline-first study space. Make flashcards, review what is due, and let spaced repetition bring difficult material back sooner.

Everything stays in your browser. There is no account, server, build step, or dependency.

## Run it

```bash
python3 -m http.server 4174
```

Open [http://localhost:4174](http://localhost:4174).

## Make cards quickly

Add cards one at a time in **Library**, or paste multiple lines in this format:

```text
What is a closure? :: A function that retains access to its lexical scope.
What does HTTP 404 mean? :: The requested resource was not found.
```

## Study

Open **Review**, reveal the answer, then choose Again, Hard, Good, or Easy. Each rating adjusts the next review date. Press Space to reveal an answer and keys 1–4 to rate it.

Export a JSON backup from the sidebar. Import it on another device to move your collection; data is otherwise stored only in this browser.

## Privacy

Your cards and review history are stored in this browser's local storage. Clearing browser data deletes them, so export a backup if you want to keep a copy.

## License

MIT
