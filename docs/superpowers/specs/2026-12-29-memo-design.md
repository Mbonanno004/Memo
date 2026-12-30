# Memo design

Approved December 29, 2026

## What Memo is for

Memo is a task app built around a semester of classes, with everything TickTick charges for included free. It opens on your current semester, takes spoken instructions, and works on every device you own.

Four things started it:

- TickTick charges a fee for its full set of features.
- Its semester board takes several taps to reach.
- Its bottom bar can't hold a specific list.
- You can't speak inside the app and have tasks made for you.

### Goals

- Any pinned list, board, or view is one tap away from every main screen.
- One sentence, spoken or typed, can create or change many tasks.
- It feels as quick and calm as TickTick, close to its look without copying its artwork or icons.
- It costs nothing to run for one person. The optional iPhone app is the exception.
- Everyone signs in to their own account from day one, so opening it to the public needs no rewrite.

### Left out on purpose

Tags, habits, countdowns, the focus timer, shared lists, billing, and Android are not in this design. Priorities, file attachments, and links to other calendars wait until someone misses them.

### What would make it a failure

- Reaching the semester board takes more than one tap.
- A task or an edit disappears with no way to get it back, including one made offline.
- A reminder doesn't arrive.
- Running it for one person starts to cost money.

## Screens and behavior

The mockups (kept outside this repository) set the look: pale grey ground, white rounded task cards, one blue accent, and a color for each class. Dark mode follows the device. Where the mockups and this document differ, this document wins.

### Getting around

- The phone has a floating bottom bar with one to five pins. A pin can be any list, board, semester, or view.
- The microphone sits beside the bar on every main screen, with a smaller add button above it.
- A menu button opens everything that isn't pinned, plus search and settings.
- One pin is marked as the place Memo opens to.
- On a computer, the same pins sit at the top of a sidebar, with everything else below them.
- Pins and the opening place are the same on all of a person's devices.

### Semesters

A semester is its own kind of board. It has a name, start and end dates, and classes, each with a name and a color.

- **On a phone:** one class fills the screen. Swipe left or right, or tap a class name, to change class.
- **Within a class:** tasks fall under Overdue, This week, Later, No date, and Completed. Completed starts closed. Empty groups don't show.
- **Order:** by due date, then time, then the order they were added. Weeks start on Monday, which can be changed.
- **By due date:** a button in the top corner mixes all classes into one list by day.
- **On a computer:** classes are columns side by side. Dragging a task to another column changes its class.
- **Ending a semester:** archiving hides it from every view and stops its reminders. It can be opened, searched, and restored. Memo offers to archive a semester the day after its end date, and never does it unasked. If a newer semester exists, it offers to move the pin and opening place to that one.

### Lists and ordinary boards

A list is a plain set of tasks. A board is the same as a semester without dates, with columns in place of classes, and tasks can be dragged into any order. Inbox is a list that always exists and holds tasks added without a place.

### Tasks

| Part | How it works |
| --- | --- |
| Title | Required. |
| Notes | Plain text; web links can be tapped. |
| Checklist | Items that tick off inside the task. |
| Due | A date, with an optional time. No end time. |
| Repeat | Daily, weekly on chosen days, monthly, or yearly, at any interval. Counts from the due date or from when it was done. Can stop on a date; class tasks stop at the semester's end unless changed. |
| Reminders | Automatic or set by hand (below). |
| Place | One list, one board column, or one class. |

- **Adding by hand:** the add button opens one text field, set to the list or class on screen. Dates in the text, such as "Fri 5pm", are picked up and shown before saving. Pasting several lines offers to make one task per line, which makes it quick to fill a new semester. This works offline.
- **Finishing a repeating task:** moves the task to its next date that isn't in the past and unticks its checklist. The finished one stays under Completed with its title and date, and can be undone.
- **Deleting:** shows an undo message, then keeps the task in Trash for 30 days.

### Reminders

- Class tasks get one at 6 PM the evening before they're due. If the task has a time, they also get one an hour before.
- Tasks outside a semester get none unless someone sets one.
- Each default can be changed for the whole app, for one class or list, or for one task. The closest setting wins.
- Changing a default updates every open task that still uses it.
- A reminder is cancelled when its task is finished, deleted, or archived. One whose time had already passed when the task was added is not sent.
- Tapping a reminder opens the task. Times such as 6 PM follow the person's home time zone. Memo offers to change it when a device is in another zone.
- On an iPhone, the web version can only send reminders after it's added to the Home Screen. Setup walks through that.

### Today, Calendar, and search

- **Today** shows everything overdue or due today, from every list and class.
- **Calendar** on a phone shows a week that opens into a month, with the chosen day's tasks below. On a computer it shows a month grid, and dragging a task to a day changes its date. Repeating tasks show their future dates.
- **Search** covers titles and notes, including finished and archived tasks.

### iPhone widgets

Widgets arrive with the iPhone app, because iPhones don't let web apps add them.

- **Large:** the next tasks from a chosen list or semester. Tasks can be ticked off in place.
- **Medium:** the next tasks from a chosen list or semester. Tasks can be ticked off in place.
- **Small:** how many tasks are due today, and the next one.
- **Small:** opens Memo already listening.

## The assistant

Tap the microphone and speak for up to 60 seconds, or type. Memo makes the changes right away, then lists each one with its own Undo and an Undo all.

### What it can do

It can add, edit, move, finish, reopen, and delete tasks, and answer simple questions such as "what's due Friday?". It can't create or archive semesters, or change settings.

### When it stops to ask

- **Before deleting anything,** or changing more than five existing tasks, it shows the list and waits for a yes.
- **When a request could mean two things,** such as two tasks called "Quiz 2", it asks one short question.
- **When it can't tell where a new task goes,** it uses the class or list on screen, or Inbox if there is none.

### Undo

Undo stays available for 24 hours in a Recent changes list. If a task was edited after the assistant touched it, undo leaves that task alone and says so.

### When it can't answer

- **No connection:** the microphone explains that it needs one. Adding by hand still works.
- **Daily limit reached or the service is down:** Memo says so and offers to save typed text as an Inbox task. A recording stays on the device for a retry.

### How it works

A recording goes to Memo's server, which passes it to Google's Gemini along with today's date, the time zone, the list and class names, and the titles and dates of open tasks and those finished in the last 30 days. Notes and checklists are sent only for a task the request is about. Gemini hears the recording directly, so no separate speech service is needed. Its reply must be a list of allowed changes. The server checks each one against that person's own data before applying it, and refuses anything else.

- Gemini [accepts recordings](https://ai.google.dev/gemini-api/docs/audio.md.txt) in the formats phones and browsers make.
- The free tier [reportedly allows about 500 requests a day](https://www.aifreeapi.com/en/posts/gemini-api-rate-limits-per-tier) on the lighter models. Google doesn't publish the figure, so the limit is checked when this part is built.
- Google may use free-tier content to improve its products. Settings says this, and the assistant can be switched off.
- Memo deletes the recording once it has been handled.
- The model sits behind one replaceable piece of code, so it can be changed later, for example if Memo goes public.

## How it gets built

Memo is one web app that is later wrapped as an app for each device.

- **The Memo app, one codebase:** browser and Home Screen first, then iPhone, Mac, and Windows apps. It keeps a full copy of the person's tasks, so it opens fast and works offline. Changes sync both ways with Supabase.
- **Supabase:** accounts, the main copy of the tasks, and small server functions. Each person can only reach their own data.
- **Google Gemini:** turns speech or text into changes. Called by Supabase only when the assistant is used.
- **Apple and browser notifications:** deliver reminders. Supabase checks every minute for ones that are due.

### Approaches considered

| Approach | Good | Bad | Choice |
| --- | --- | --- | --- |
| One web app, wrapped for each device | One codebase; the web version carries over; quickest to something usable | iPhone app feels slightly less native; the widget is a small separate piece | Chosen |
| Expo | Most native iPhone feel; easier widget | More work to make web, Mac, and Windows feel right | No |
| Separate Apple and web apps | Best feel on iPhone and Mac | Every feature is built twice | No |

### Tools

| Job | Tool |
| --- | --- |
| App | React and TypeScript, built with Vite |
| Copy on each device | IndexedDB, through Dexie |
| Accounts, database, server functions | Supabase |
| Web hosting | Vercel, as plain static files |
| iPhone app | Capacitor, with a small Swift widget |
| Mac and Windows apps | Tauri |

### What is stored

- **Places:** semesters, boards, and lists share one table, marked by kind. Classes and columns are sections of a place.
- **Tasks:** belong to a place and, if it has them, a section. Checklist items are stored inside the task.
- **Done history:** one row each time a repeating task is finished, with its title, place, and date.
- **Settings:** pins, opening place, reminder defaults, week start, and home time zone.
- **Devices:** where to send notifications.
- **Assistant changes:** what each request changed, kept for 24 hours so it can be undone.

Every row carries its owner, and database rules stop anyone reading or changing another person's rows. Dates without a time are stored as plain dates, so they never shift with the time zone. Timed tasks keep the time zone they were made in.

### How syncing works

1. Every change is saved on the device first and shows at once.
2. The change joins a queue on the device, which is sent when there is a connection.
3. Each device asks the server for anything newer than its last sync: on opening, on reconnecting, and when the server signals a change.
4. If two devices change different parts of a task, both changes stay. Each checklist item counts as its own part. If they change the same part, the one that reaches the server last wins, and the replaced version can be restored from the task's history for 30 days.
5. Deleted items are marked and not erased for 30 days, so a device that was offline can't bring them back by accident. If one device edits a task that another deleted, the task is kept.

IDs are made on the device, and sending the same change twice has no further effect. A change the server refuses is kept and shown to the person, never dropped silently.

### Signing in

Email and password, with a reset by email. A device stays signed in until the person signs out. Sign-up is closed at first, so only invited accounts work.

### How reminders are sent

The server works out each reminder's exact time whenever a task or default changes. A [job that runs every minute](https://supabase.com/docs/guides/functions/schedule-functions.md) sends the ones that are due. If a send fails or its result is unknown, it tries again, because a rare repeat is better than a missed reminder. Repeats carry the same ID, so a device replaces the first one where it can. A task added offline gets its reminder once that device reconnects. The later iPhone app is also sent reminders by the server. The Mac and Windows apps keep running in the background so that they can show them.

### What it costs

| Part | Cost for one person | Watch for |
| --- | --- | --- |
| Supabase | Free, up to [500 MB of data](https://supabase.com/pricing.md) | [Pauses](https://supabase.com/kb/faqs/platform/free-project-pausing) after about a week of little use; data is kept. The daily job below guards against this |
| Vercel | Free for personal use | A public product may need a paid plan |
| Gemini | Free tier | Daily request limit |
| Apple | [$99 a year](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid), only for the iPhone app | Without it, the app must be reinstalled every 7 days |

A small daily job on Vercel does two things. It uses the database, so a school break doesn't pause it, and it saves a private backup outside Supabase, keeping the last 30. If the job fails twice in a row, the owner gets an email.

### Privacy and safety

- The code is public on GitHub, so keys, personal data, and real task names never go in it. Tests use made-up classes.
- The Gemini key stays on the server.
- Settings can export everything as a file and delete the account.

## Build order

Each stage ends with something that can be used.

1. **Semester board on the web.** Accounts, semesters and classes, lists, tasks with due dates, swiping, the bottom bar and opening place, offline use and syncing, reminders, and adding Memo to the iPhone's Home Screen.
2. **Ready to leave TickTick.** Repeating tasks, checklists, ordinary boards, Today, Calendar, search, Trash, dark mode, export, and the TickTick import.
3. **The assistant.** Speaking and typing, undo, and confirmations.
4. **Mac and Windows apps.** The same app in its own window, with notifications.
5. **iPhone app and widgets.** Needs a decision on Apple's yearly fee.
6. **Talking to Memo from the Claude app.** A connector that offers the same actions as the assistant.

Stages 1 to 3 are the web app. Every stage gets its own build plan, written when it's reached.

### Bringing tasks over from TickTick

Memo reads the backup file that TickTick's web app makes under [Settings, Backup](https://super-productivity.com/docs/how-to/import-from-ticktick/). It brings in open tasks with their notes, checklists, dates, repeats, and reminders, and leaves finished tasks behind. A preview shows each TickTick list and asks whether it becomes a semester, a board, or a list. Lists with no open tasks, such as past semesters, start unticked. Importing the same file twice adds nothing new. Anything Memo has no place for, such as an end time or a tag, goes in the task's notes.

## How we know it works

- **Automatic tests** cover repeating dates, reminder times, syncing, undo, and the import. They include daylight saving changes and month ends.
- **Sync tests** run two devices offline with conflicting edits and check that nothing is lost.
- **Privacy tests** try to read and change one account's data from another.
- **Assistant tests** run a fixed set of spoken and typed requests and compare the changes made.
- **On real devices:** swiping, the Home Screen version, and reminders are checked on an iPhone, and the board on a Mac and a Windows PC, before each stage is called done.
- **Speed:** the opening screen shows tasks within one second on an iPhone that has opened Memo before, even offline. The assistant answers a short request in about five seconds.
- **Accessible:** everything works by keyboard on a computer and with VoiceOver on an iPhone, and every swipe or drag has a tap alternative.

## Left to the builder

Folder layout, component structure, exact library versions, the wording of small messages, animation details, and the precise Gemini model.
