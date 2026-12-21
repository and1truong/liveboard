Design a mockup (no production code needed — static HTML/CSS or images are fine) for a macOS desktop app called "Perch".
WHAT IT IS
Perch is a private, single-user note-taking app. Only one person uses it: there are no followers, no other users, no public feed. It borrows the look and feel of a Twitter-style client so that writing a note feels as light as posting a tweet.
THE METAPHOR
- Channel = an account. Each channel (e.g. "Work", "Reading", "Ideas", "Family") has its own avatar, display name, short bio and an optional header image, like a profile.
- Note = a post. It can be short text, a link, a checklist item (to-do with a checkbox), a voice memo, or a post with photos.
- Thread = replies. Any note can grow a reply chain to add follow-ups to an idea.
- Home = a timeline of all channels mixed, newest at the top. Opening a channel shows only that channel's notes, like visiting a profile.
- Sections = lists. They group channels, e.g. "Personal" and "Projects".
- Pinned note = a pinned post at the top of a channel.
- Quoting another note = linking two notes together.
- Agent = a bot account. Each AI agent has its own avatar, name, bio and a clear "bot" badge, so its posts never look like the owner's.
KEY FEATURES TO SHOW
- A composer that feels like posting a tweet: quick to open (also from a global shortcut), with buttons for photo, checklist, voice and schedule-for-later, and a channel picker that shows the channel avatar.
- Photo upload that feels like attaching photos to a tweet: thumbnails appear in the composer at once, 1–4 photos are laid out in the familiar grid, each can be removed or given alt text, and a click opens a full-screen viewer.
- Thread view: the parent note and its replies, with an inline reply box.
- Search across all notes, with filters (channel, has photos, to-dos, date).
- To-dos: notes with a checkbox, plus a way to see open to-dos across channels.
- Reminders: "remind me about this note" at a time.
- Agents: the owner @mentions an agent in a note or a reply, and the agent answers in the thread. The answer streams in while it is written.
- Private chat with an agent, like a DM.
- Scheduled agents post by themselves, e.g. a morning digest in a channel. Group or collapse these runs so they do not flood the timeline.
- An agent can ask the owner a question and wait. The question shows answer buttons in place.
- An Activity tab, like Twitter notifications: agent replies, questions waiting for the owner, reminders.
- A Home filter: "Everything" / "Only my notes".
DO NOT include social metrics: no likes, retweets, follower counts or "who to follow". If a small action is useful (star, pin, mark done), make it about the owner's own organisation.
UX INSPIRATION
Learn from the UX of Sparrow Mail for Mac (and Tweetie for Mac, which inspired it). Use its ideas, not its branding:
- A narrow vertical strip of channel avatars on the left, with unread or activity dots, so you can switch channels with one click or a keyboard shortcut.
- Very little chrome. Content first, quiet toolbars, clean spacing.
- Quick inline actions that appear on hover, plus quick reply without leaving the list.
- Panels that slide in (thread, photo viewer) instead of new windows.
- Native macOS feel: traffic-light window controls, a translucent sidebar, good keyboard support.
- Small moments of delight: smooth transitions, a satisfying send.
DESIGN FREEDOM
You choose the visual design: colours, typography, spacing, radius, icon style. At the end, list the design tokens you chose (colour roles for light and dark, type scale, spacing, radius, shadows), so the design can be built later.
MUST COVER
- Theme: light, dark, and "follow system". Show the main screen in both light and dark, and show where the owner picks the theme.
- Empty states, each friendly and helpful with one clear action:
  - first launch (no channels yet)
  - a new channel with no notes
  - a thread with no replies
  - search with no results
  - no open to-dos ("all done")
SCREENS (suggested — add or merge as you see fit)
1. Home timeline (all channels)
2. Channel profile view
3. Thread view
4. Composer with photos attached
5. Full-screen photo viewer
6. Search with results
7. Empty states
8. Theme setting
9. Agent profile (bio, what it can do, its schedule, recent posts)
10. A thread where an agent is replying (streaming) and a question waiting for the owner
11. DM with an agent
12. Activity tab
Explain your key design decisions briefly next to the mockup.
