# Environment and dev resources

Read on demand, when `~/.agents/AGENTS.md` points here.

- Do not assume tools the user has not installed. Check the machine's existing setup before asking the user to act. Containers run on Docker or Podman: use the one the machine has (`docker ps`, `podman ps`).
- Use your own dev resources (your own database container or port), not the user's other projects'. Ask before resetting dev data; a one-time permission does not extend to later resets.
- Host ports: while a project is only being scaffolded or tried out, its framework's default ports are fine, or the next free port when a default is taken. Once it is a real project, every one of its own dev servers (frontend, backend, the app container; Nuxt, Node, Java or whatever it runs) moves to a small block in the 88xx series (for example 8801 the app, 8802 its backend), so several projects can run at once. Third-party services (databases, caches, mail catchers, object stores) keep their usual ports. A session sees only its own project, so before a project takes a block, check what is listening, which containers run (`docker ps` or `podman ps`) and which services of the user exist (one that is stopped right now is not among the listening ports, and takes its port back when it starts), and take a free block; record the chosen ports in the project's committed config and README.

  | System | Listening ports | The user's services |
  |---|---|---|
  | Linux | `ss -ltn` | `systemctl list-unit-files --type=service`, once as is and once with `--user` |
  | macOS | `lsof -nP -iTCP -sTCP:LISTEN` | `launchctl list` |
  | Windows | `Get-NetTCPConnection -State Listen` (or `netstat -ano`) | `Get-Service` |

- Do not run expensive environment steps (image builds) before the work needs them.
- Build caches: remove one-off build output (binaries and caches made for a single piece of work, such as those under a scratch folder) when that work is finished. Clean a regular build cache only once it has grown past about 1 GB; check its size first (for Go: `du -sh "$(go env GOCACHE)"`, then `go clean -cache`). Leave dependency caches (Go's module cache and the like) unless the user asks.
- Before production, breaking changes and rebaselines are fine. Prefer the cleaner design over compatibility shims.
