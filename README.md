# TaskFlow – Jira-style Kanban Board (Frontend)

TaskFlow is a lightweight, responsive, Jira-style Kanban board you can open directly in a browser. It includes drag-and-drop, WIP limits, labels, search/filters, keyboard shortcuts, and JSON import/export. Data persists in LocalStorage.

## Preview
- Blue vertical nav (Dashboard, Board, Reports, Settings)
- Top toolbar with Board title, search, Quick Filters, label filter, Export/Import
- Columns: To Do, In Progress, Review, Done
- White ticket cards with bold titles, label pills, avatars, and compact metadata

## Features
- Drag & drop between columns with persistence (LocalStorage)
- Per-column WIP limits with badge and enforcement
- Add/Edit/Delete tasks via modal
  - Fields: title, priority, due date, labels (comma-separated)
- Filters and search
  - Search by title
  - Quick Filters: High priority, Assigned to me (demo: user 1)
  - Label filter
- Keyboard shortcuts: N (new task), F (focus search)
- Import/Export board as JSON
- Responsive layout, light theme, Segoe UI/Arial font

## Getting Started
Static frontend. No build step required.

1) Open the board
- Double-click `index.html` or:
  - Windows PowerShell: `start .\\index.html`
  - macOS: `open ./index.html`
  - Linux: `xdg-open ./index.html`

2) Use the board
- Click “Add Task” or press N
- Drag cards between columns; state auto-saves
- Use search, Quick Filters, and Label filter
- Export to download JSON; Import to load back

## File Structure
- `index.html` – Sidebar, toolbar, board, modal
- `styles.css` – Light Jira-style theme and responsive styles
- `app.js` – State, rendering, DnD, modal, filters, WIP, import/export

## Data & Persistence
- LocalStorage key: `taskflow_tasks_v1`
- First load seeds example tasks; changes persist automatically
- Import expects an array of task objects (see schema); export produces the same shape

### Task Schema (JSON)
```json
{
  "id": "t123",
  "title": "Fix onboarding flow",
  "assignees": [1, 2],
  "priority": "low|med|high",
  "tags": ["bug", "design"],
  "column": "todo|inprogress|review|done",
  "comments": 0,
  "attachments": 0,
  "mentions": 0,
  "dueDate": "2025-09-16"
}
```

## WIP Limits
- Defaults: `todo: 9`, `inprogress: 5`, `review: 4`, `done: 0` (0 = show count only)
- When a column reaches its limit, add/move is blocked with a message
- Badges turn red when over the limit (if you lower limits in code)

## Customization
- Change WIP limits in `app.js` at `state.wipLimits`
- Adjust colors/fonts in `styles.css` root variables
- Update label colors via `.label-pill` variants in `styles.css`

## Notes
- “Assigned to me” uses demo user id 1 for filtering
- Attachment/comment counters are presentational in this version

## License
MIT


