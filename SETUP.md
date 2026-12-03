# Football Player Auction — setup guide

Two screens, kept in sync live:

- **Host controls**: on your phone. Tap owners to bid, mark players sold.
- **Projector screen**: on the laptop connected to the projector. Shows the player card, live bids, and final results with a PDF download.

There are two ways to run it.

| Mode | What you need | Host on phone? |
|---|---|---|
| Same-laptop | Nothing. Just open `index.html` | No. Host and projector are two windows on one laptop |
| Live sync | A free Firebase database (10 minutes, once) and Vercel | **Yes** |

---

## Part 1: Create the free live database (Firebase)

1. Go to **https://console.firebase.google.com** and sign in with a Google account.
2. Click **Create a project**. Name it something like `football-auction`. You can turn Google Analytics off. Click **Create**.
3. In the left menu, open **Build → Realtime Database**, then click **Create Database**.
   - Location: **Singapore (asia-southeast1)** is closest to India.
   - Security rules: choose **Start in test mode**. Click **Enable**.
4. Open the **Rules** tab on that page. Replace everything with the contents of `database.rules.json` from this folder, then click **Publish**.
   (Test mode switches itself off after 30 days. These rules keep it working.)
5. Click the **gear icon → Project settings**. Scroll to **Your apps** and click the **web icon `</>`**. Give it any nickname and click **Register app**.
6. You'll see a block of code containing `const firebaseConfig = { ... }`. Copy everything **between the curly braces**, including `apiKey`, `authDomain`, `databaseURL` and the rest.
   - Make sure `databaseURL` is in there. If it isn't, the database from step 3 wasn't created yet. Create it, then refresh this page.

## Part 2: Put the settings into config.js

Open `config.js` in Notepad (Windows) or TextEdit (Mac). Replace `firebase: null,` with your settings, like this:

```js
firebase: {
  apiKey: "AIza....",
  authDomain: "football-auction-xxxx.firebaseapp.com",
  databaseURL: "https://football-auction-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "football-auction-xxxx",
  storageBucket: "football-auction-xxxx.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
},
```

Save the file. (These values are safe to put on a website. Firebase expects them to be public.)

## Part 3: Put it on GitHub and Vercel

1. Push this folder to a new GitHub repository. With GitHub Desktop: **File → Add local repository**, choose this folder, then **Publish repository**.
2. Go to **https://vercel.com**, sign in with GitHub, and click **Add New → Project**.
3. Pick your repository and click **Deploy**. There's no build step and nothing to change.
4. Vercel gives you a link like `https://football-auction.vercel.app`.

Every time you push a change to GitHub, Vercel updates the site automatically.

## Part 4: On the night

1. **Laptop** (connected to the projector): open your Vercel link, click **Projector screen**, then **Full screen**.
2. **Phone**: open the same link, tap **Host controls**. The badge at the top turns green: **Projector live**.
3. On the phone, open **Setup** first. Add the owners' names and photos, and your players with photos, positions and base prices.
4. Run the auction:
   - **Next →**: puts the next player on the screen.
   - **Tap an owner** each time they bid. The same owner can be tapped again.
   - **+2 / +5 / +10**: tap first for a jump bid, then tap the owner. **Exact** lets you type any amount.
   - **↶ Undo**: removes the last bid. **Unsold**: skips the player. **SOLD**: gives the player to the leading owner.
5. When the last player is done, the projector switches to **Final squads** automatically. You can also show it any time from **Squads → Show final results on projector**. Click **Download PDF** on the projector to save the results.

## Good to know

- Owners with a full squad (6 players) are greyed out and can't be tapped.
- Owners can't bid more points than they have left. Turn on **Keep 1 point back for every empty squad slot** in Setup if every squad must be completed.
- Laptop shortcuts on the host screen: **1–8** to bid for an owner, **S** sold, **U** undo, **P** unsold, **N** next.
- To run a second, separate auction, change `room: "main"` in `config.js` to another word.
- Keep your Vercel link private. Anyone who has it can open the host controls.
- Phone photos are shrunk automatically before saving, so large photos are fine.
