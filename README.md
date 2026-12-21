# Mothfold

*Fold the night until it wakes.*

The moon has gone missing. The moths that carried its light were split in two and fell asleep all over the night. The night is a piece of cloth, so fold it: draw a crease anywhere, at any angle, and every half that lands on its twin wakes up as a moth and flies home.

Mothfold is a one-finger puzzle game for iPhone. It is in English and Arabic, runs in Safari, installs to the Home Screen and works offline. It has no dependencies, no build step, no server, no ads and no tracking.

## بالعربية

**طيّة الليل** لعبة ألغاز بإصبع واحد. ارسم خطًا في أي مكان على قماش الليل ليُطوى، فإذا وقع نائم على توأمه استيقظ فراشة وأنار القمر.

تفتح اللعبة بالعربية تلقائيًا إذا كانت لغة الهاتف العربية. وللتبديل اضغط زر اللغة في الشاشة الرئيسية، أو افتح الإعدادات.

## How to play

1. Drag across the cloth to draw a crease. Lift your finger to fold.
2. Two matching sleepers that touch wake as a **moth** and light the moon.
3. A sleeper that lands on empty sky leaves a **shadow**. One that lands on the wrong sleeper smothers it.
4. A sleeper on the crease is **pinned** and does nothing.
5. Two shadows folded together disappear.
6. Fill the moon before the sky fills up. The gold hem shows the room left.

Slide back to where you started to cancel. Use a second finger to hold both ends of the crease.

The game follows the phone's language. Change it with the button on the main menu or in Settings.

| Mode | What it is |
| --- | --- |
| New game | Endless nights. Choose one keepsake each morning. |
| Tonight's sky | One seeded sky a day, the same for everyone. |
| Candlelight | 90 seconds, and every moth adds time. Unlocks at night 4. |

## Put it on GitHub Pages

You need a free GitHub account. A computer is easiest, because it can upload folders.

1. Unzip `mothfold.zip`. You get a folder called `mothfold`.
2. On github.com, choose **+**, then **New repository**. Name it `mothfold`, set it to **Public**, and create it.
3. On the new repository page, choose **uploading an existing file**.
4. Open the `mothfold` folder, select **everything inside it** and drag it onto the page. `index.html` must sit at the top level of the repository, not inside another folder.
5. Wait for the files to finish, then choose **Commit changes**.
6. Go to **Settings**, then **Pages**. Under *Build and deployment*, set the source to **Deploy from a branch**, the branch to **main** and the folder to **/ (root)**. Save.
7. After a minute or two the page shows your address: `https://YOUR-NAME.github.io/mothfold/`

`.nojekyll` is a hidden file and may not be uploaded by drag and drop. The game works without it.

Prefer the command line?

```bash
cd mothfold
git init -b main
git add .
git commit -m "Mothfold 1.0"
git remote add origin https://github.com/YOUR-NAME/mothfold.git
git push -u origin main
```

Then do step 6.

## Install it on an iPhone

1. Open your GitHub Pages address in **Safari** and wait for the main menu.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open Mothfold from its icon once while you are online. After that it works offline.

The Home Screen app keeps its own save, separate from Safari. To carry progress across, use **Settings, Move my progress** inside the game.

No sound? The game follows the silent switch on the side of the phone.

## Update the game later

Change your files, then raise `VERSION` at the top of `service-worker.js` (for example `mothfold-1.1.1`) and upload again. Phones fetch the new copy the next time they open the game online and show it on the launch after that.

## What is in the folder

```
mothfold/
  index.html            page shell
  manifest.json         name, icons and colours for the Home Screen
  service-worker.js     offline copy
  css/                  base.css, screens.css
  fonts/                Bellota, Marhey and Baloo Bhaijaan 2 (SIL Open Font License, included)
  icons/                app icons and iPhone launch images
  js/
    main.js             start-up
    game.js             ties everything together
    input.js            fingers to creases
    tutorial.js         the five tutorial tables
    audio.js            all sound and music, synthesised
    core/               pure logic: rules, geometry, random numbers, words, saving
                        content.js has the English text, ar.js the Arabic
    view/               canvas drawing: cloth, sleepers, moths, effects
    ui/                 panels, icons, the constellation picture
  tests/                automated tests and the balance simulator
```

To change the difficulty, edit `nightPlan` in `js/core/rules.js`, then run `npm run balance` to see how far bots of different skill get.

```bash
npm start          # play at http://localhost:8080
npm test           # rules, tutorial, translation and offline-list tests (Node 20 or later)
npm run balance    # simulated runs
```

## Testing checklist

Try these on the phone itself after deploying.

- [ ] The main menu appears after the loading screen.
- [ ] New game shows the opening and the tutorial. All five steps can be finished.
- [ ] A crease follows the finger smoothly. Sliding back cancels it.
- [ ] A second finger holds the other end of the crease.
- [ ] Sound and music play with the silent switch off, and both sliders work.
- [ ] Pause, resume, restart and main menu work.
- [ ] Close the game mid-run and reopen it. Continue brings back the same sky.
- [ ] Finish a night and choose a keepsake.
- [ ] Lose a run. The constellation appears, and Save picture opens the share sheet.
- [ ] Switch between English and Arabic from the main menu and from Settings.
- [ ] Turn the phone sideways and back.
- [ ] Add to Home Screen. The icon and name are right, and it opens full screen.
- [ ] Turn on Airplane Mode, close the app, open it from the icon and play.
