# Electricityworx planning

The site has five tabs along the top:

| Tab | What it's for | What you load |
|---|---|---|
| **Orders** | The job reallocator (below) | Scheduled bookings export from Dynamics |
| **Surveys** | Every open survey against its SLA: 5 working days from the day Fibrus authorised it (the Created On date), not counting weekends or NI bank holidays. Change the SLA or count calendar days on the page | Active Installation Sub Tasks, Survey Required view |
| **Build work** | Poles and civils waiting to be done, against Fibrus's required date, with a total of each work item | Build work required view |
| **Install forecast** | Fibrus's monthly forecast against install capacity from the rota (install crews × installs per crew a day), with bookings by day | The Install forecast workbook |
| **Time off** | Who's working, off, in GB, in England, training or closed each day, from the NI sheet of the same workbook. "Apply time off to the crew list" books those days off on the Orders crew list, so the reallocator leaves those crews out | The Install forecast workbook |

### Planning surveys and build work

Add your surveyors on **Surveys**, and your poling and civils teams on **Build work**, with where each one starts from. Once the export is loaded, the work is planned straight away:
- who does each job, on which day, and in what order;
- the most urgent first (against the SLA or the required date), then grouped by area;
- within each person's day (at their first job by the start time, last job done by the finish time), their limit a day, and their days off.

Build teams stay out overnight: each day carries on from where they finished the day before, and they go home when the run is done, before a day off and at the weekend. Untick "Stays out overnight" in a team's Edit window to bring them home every night.

Surveys already booked keep their day. On Build work, choose whether dates already planned in Dynamics are kept (unless after the required date) or ignored so everything is planned fresh. Change who or which day in the table, or click a job on the map and choose them in the box beside it, and that job is locked while the rest is re-planned.

On Build work you can also set runs yourself: pick a day, then in each team's run use the arrows to change the order, ✕ to take a job out, and **Add a job to this run** to put one in (it goes where it adds the least driving). A run you've changed says **Set by you**; the planner leaves it exactly as it is and plans everything else around it. **Let the planner do it** hands it back. Runs you set are kept in this browser until their day has passed.

When poling (or civils) is finished but the task is still open in Dynamics because the other part isn't done, tick **Poles done** (or **Civils done**) under that part in the Plan column. That part comes out of the plan, the work summary and the poles count, and Planned Completion Date 1 is worked out from what's left. Filter the table with **Part done, waiting on the rest** to see them. The ticks are shared with your team (task numbers only). Poles go to poling teams and everything else to civils; set how long each work item takes in the **Work to do** table.

Each plan has three buttons:
- **Download for Dynamics** gives you the export back with Planned Survey Date (or Planned Completion Date 1) filled in, ready to import.
- **Download the plan** is an Excel list of each person's runs.
- **Copy the plan** is ready to paste into a message.

Where build work can need a TTRO (the Cumbria site), each task in the **All tasks** table has a **TTRO required** box. Tick it, then track the submission: not submitted yet, submitted and pending approval, rejected or accepted. If it's rejected, a second submission appears. Work waiting on a TTRO isn't planned until the TTRO is accepted, and the TTRO status is shared with your team.

Each task also has a **Permit/Public** drop-down. Choose Permit or Public; the choice is shared with your team, shows on the poling job sheets and in the copied list, and you can filter the table by it with the drop-down above the table.

On Build work, **Poling job sheets** lets you type each pole's size, then download a PDF for the poling team. It starts with a map of the whole poling plan and a list of every job, then has a page for each team and day: a map of that run, then each job in order, with a Google Maps link for each job and for the whole run. Pole sizes are kept on that computer.

Book anyone off (install crews, surveyors, build teams) from **Time off → Book someone off**, or tap the days next to a surveyor or team. Install crews booked off aren't given jobs on Orders.

On the NI sheet, an empty weekday cell filled red means the crew is off. 1 is a working day, 0.5 a half day; GB, ENG, closed, training and Add On are read as written. The row under each crew is their mate.

## Orders: the job reallocator

A website for planning the day's scheduled bookings. Load the Dynamics export, and it suggests who should take each job: shortest driving, within each crew's skills, limits and working day. It then gives you the file back, ready to import. The **All jobs** table lists every job with its engineer in a dropdown: change one, and that job is locked to them while every run is re-planned around it.

- **Your data stays private.** The Dynamics export (customers, addresses, jobs) is read in your browser and never uploaded. That includes fail reports and your TomTom key.
- **The team stays in step.** With team sharing on, every planner sees the same crew list, crew settings, Rules, zone colours and desk-note ticks.

---

## 1. Put the site on GitHub Pages

1. Sign in to GitHub. If you don't want your own username in the web address, use an organisation account, as you did for the Glen fixtures site.
2. Create a new repository called `job-reallocator`. It can be public: the code holds no customer or crew data.
3. On the repository page, click **Add file → Upload files**, then **choose your files**. Select **every file in this folder** (on an iPad: tap **Select**, then **Select All**) and upload them. Every file sits at the top level; there are no folders. Then click **Commit changes**.
4. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**. Click **Save**.
5. After a minute or two, the site is live at `https://<your-account>.github.io/job-reallocator/`.

To update the site later, upload the changed files the same way.

> If the page won't open on the work laptop, the network may be blocking `github.io`. Ask IT to allow your site's address, plus `fonts.googleapis.com`, `unpkg.com` and `tiles.openfreemap.org` for the map. If you use TomTom, also allow `api.tomtom.com`. For team sharing, also allow `gstatic.com`, `googleapis.com` and `firebaseapp.com`.

## 2. Switch on team sharing (Firebase)

The site works without this, but then everything is saved on that one computer. Firebase's free plan is plenty for a planning team.

1. Go to <https://console.firebase.google.com>, click **Create a project**, and name it, for example `job-reallocator`. You can turn Google Analytics off.
2. In the project, click the **</>** (Web) icon to add a web app. Name it `job-reallocator`; you don't need Firebase Hosting. Firebase then shows a `firebaseConfig` block.
3. Open `firebase-config.js`:
   - Copy `apiKey`, `authDomain`, `projectId` and `appId` from that block.
   - Put your own email in `OWNER_EMAIL`.
   - Upload the file to GitHub again.
4. In Firebase, go to **Build → Authentication → Get started → Sign-in method**, and turn on **Email/Password**.
5. Still in Authentication, go to **Settings → Authorised domains → Add domain**, and add `<your-account>.github.io`.
6. Go to **Build → Firestore Database → Create database**. Choose **europe-west2 (London)**, then **production mode**.
7. In Firestore, open the **Rules** tab:
   - Delete what's there and paste in everything from `firestore.rules`.
   - Check the owner email in it matches `OWNER_EMAIL`, in lower case.
   - Click **Publish**.

## 3. Create the team

1. Open the site and click **Team sharing** at the top.
2. Choose **Create account**, using your `OWNER_EMAIL` and a password.
3. Click the link in the email Firebase sends you, then press **I've clicked the link**.
4. Press **Create the team**. Your crew list, Rules, zone colours and desk-note ticks are uploaded from this computer.
5. To add another planner:
   - Type their work email under **Add someone** and press **Add to team**.
   - They open the site, choose **Create account** with that email, and confirm it from their inbox.

To remove someone, click **Remove** next to their email. They're cut off straight away.

## What is shared and what isn't

| Shared with the team | Stays on each computer |
|---|---|
| Crew list, and everything set on each crew (skills, work order types, home postcode, time off, limits, colours) | The Dynamics export and everything in it |
| Rules and job times | Fail reports and fail history |
| Zone colours | TomTom key and road-distance cache |
| Desk-note ticks (by WO number) | Map view, filters and "Plan for" choice |
| | Locks and "Give to" choices, until you download the file for Dynamics |
| Surveyors and build teams: names, where they start from, hours, limits and time off | Survey and build work exports: kept only until you close the page |
| | Hours for each build work item, and your plan options |
| | The install forecast rota (staff names and days only), so Install forecast and Time off are ready next time. Time off you apply to the crew list is shared like any other time off |

Changes reach everyone within a second or two, and the site shows who made them. If two people change the same crew at the same moment, the last save wins.

## The home screen

The top of the page shows the day you're planning, and lists anyone booked off from the crew list. Once an export is loaded, it also shows:
- the headline numbers;
- the morning checklist (load, desk notes, who's off, review, download), which ticks itself off as you go;
- a map of Northern Ireland with light running along each crew's planned run.

If someone's computer is set to reduce motion, the map stays still.

## How the code is laid out

The site is plain HTML, CSS and JavaScript, with no build step. GitHub Pages serves the files as they are.

| File | What it does |
|---|---|
| `index.html` | The page |
| `app.css` | Styles |
| `core.js` | Settings, crew list, saving |
| `xlsx.js` | Reads and writes the Dynamics Excel file |
| `data.js` | Reads jobs from the export: types, zones, job times, desk notes |
| `optimiser.js` | Road distances, routes, and the search for the best allocation |
| `map.js` | The map |
| `render.js` | Summary, moves list, crews table |
| `events.js` | Buttons, the crew panel, manual "Give to" |
| `tomtom.js` | Optional real road distances from TomTom |
| `fails.js` | Fail report upload and trends |
| `notes.js` | Desk notes and long drops checklist |
| `crew-dialog.js` | The add/edit crew form |
| `exports.js` | Downloads and backups |
| `main.js` | Start-up |
| `team.js` | Team sharing (Firebase sign-in and sync) |
| `home.js` | The home screen: the fibre map animation, today's numbers and the morning checklist |
| `brand.css` | Electricityworx look: colours, type and the home screen |
| `pages.css` | The tabs and the Surveys, Build work, Install forecast and Time off pages |
| `tabs.js` | Switches between the tabs |
| `sheets.js` | Reads any Excel file (values and cell colours), working days and NI bank holidays, sortable tables |
| `minimap.js` | The map on Surveys and Build work |
| `people.js` | Surveyors and build teams, and booking anyone off |
| `planner.js` | Plans surveys and build work, and the Plan section on both pages |
| `surveys.js` | The Surveys page |
| `buildwork.js` | The Build work page |
| `forecast.js` | The Install forecast and Time off pages |
| `logo.png`, `favicon.png` | The Electricityworx logo and browser-tab icon. Replace these files to update them |
| `firebase-config.js` | Your Firebase project details |
| `firestore.rules` | Who can read and write the shared data |

The files in `` load in the order listed in `index.html` and share one global scope. `team.js` is a separate module, and it talks to the rest only through `window.APP` and `window.TEAM`.
