[Français](guide.md) · **English**

# The Humalis guide

This guide explains the whole language, from the first title to the server,
games, microcontrollers and robots. Every example is checked by the compiler
each time Humalis changes: if it is written here, it works.

Humalis is written in French: its keywords (`page`, `titre`, `bouton`,
`quand`…) are French words. The texts your site displays can be in any
language, and a site can offer several languages (see
[several languages](#28-several-languages)). The
[keyword table](#french-keywords-at-a-glance) gives the English meaning of
every word you will meet.

Read it in order, or jump straight to what interests you: each part stands on
its own.

## Contents

1. [Install and create a project](#1-install-and-create-a-project)
2. [Writing rules](#2-writing-rules)
3. [Pages](#3-pages)
4. [Elements](#4-elements)
5. [Styles](#5-styles)
6. [Layout](#6-layout)
7. [Interface elements](#7-interface-elements)
8. [Images, sound and motion](#8-images-sound-and-motion)
9. [Variables and calculations](#9-variables-and-calculations)
10. [Records, text, money and dates](#10-records-text-money-and-dates)
11. [Conditions](#11-conditions)
12. [Lists and loops](#12-lists-and-loops)
13. [Functions](#13-functions)
14. [Events](#14-events)
15. [Actions](#15-actions)
16. [Messages, dialogs and questions](#16-messages-dialogs-and-questions)
17. [Interactions](#17-interactions)
18. [Forms](#18-forms)
19. [Sharing and keeping values](#19-sharing-and-keeping-values)
20. [Navigation](#20-navigation)
21. [The server](#21-the-server)
22. [Connecting pages to the server](#22-connecting-pages-to-the-server)
23. [Using an existing API](#23-using-an-existing-api)
24. [Data from a file](#24-data-from-a-file)
25. [Choosing and uploading a file](#25-choosing-and-uploading-a-file)
26. [Charts](#26-charts)
27. [Maps](#27-maps)
28. [Several languages](#28-several-languages)
29. [Publishing a site](#29-publishing-a-site)
30. [Components and multi-file projects](#30-components-and-multi-file-projects)
31. [Testing in Humalis](#31-testing-in-humalis)
32. [Commands](#32-commands)
33. [What each target can do](#33-what-each-target-can-do)
34. [Capture application errors](#34-capture-application-errors)
35. [Recording and cropping media](#35-recording-and-cropping-media)
36. [Debugging](#36-debugging)
37. [Going to production](#37-going-to-production)
38. [A board's firmware](#38-a-boards-firmware)
39. [Buses and drivers](#39-buses-and-drivers)
40. [A connected board](#40-a-connected-board)
41. [Robots: ROS 2](#41-robots-ros-2)
42. [Games in Godot](#42-games-in-godot)
43. [Computer vision](#43-computer-vision)
44. [3D scenes in Unreal Engine 5](#44-3d-scenes-in-unreal-engine-5)

[French keywords at a glance](#french-keywords-at-a-glance)

---

## 1. Install and create a project

You need [Node.js](https://nodejs.org) 24 or later.

```sh
npm install -g humalis
humalis nouveau my-project
cd my-project
humalis developper
```

`humalis nouveau` ("new") creates a folder with a first file,
`my-project.humalis`. `humalis developper` ("develop") opens the site in your
browser and recompiles it every time you save: write, save, look.

### Running a file right away: the machine

To try a file without creating a project, without `npm install` and without a build:

```sh
humalis lancer my-file.humalis
```

The Humalis machine ("lancer" means "launch") compiles the file in memory, serves it at
`http://localhost:5173` (`--port` picks another port, `--ouvrir` opens the browser) and **writes
nothing to disk**. Every time you save, the page changes in under a second and keeps the value of its
variables as long as their declaration has not changed. A mistake shows over the page, with its file,
its line and the code at fault; the last version that worked stays alive until you fix it.

All `serveur` blocks run in memory: data, routes, rights, roles, field rules, actions, summaries,
starting data, real time, scheduled tasks, accounts and session. At start the machine creates a test
account `admin@machine.humalis` and one per role (`gerant@machine.humalis`…); their password, drawn at
random on every launch, is printed in the terminal. When you change the program, the data and the
accounts stay. Everything is lost when you stop it.

The panel at `http://localhost:5173/__machine` shows the test accounts (and creates more), the outbox,
the data in memory, and what you start by hand.

In a [multi-service project](#several-services), each route goes to the service that declares it.
Signing in to the accounts service opens one session for the whole project. Each service keeps its own
data when the program reloads.

**What the machine does not do for real.** It never fakes it silently: the command says so at start,
for what *your* file uses.

| In your file | What the machine does |
|---|---|
| e-mails (`envoyer email`, `inviter`, forgotten password) | no e-mail leaves: it is kept in the panel's outbox, with its link |
| notifications and live activities | none is pushed: kept in the outbox |
| payment (`payer`, `quand … est payee`) | the route answers 501; the panel marks a record "paid" by hand and runs what the program does next |
| PDF vouchers and documents, loyalty card, AI | the route answers 501 |
| Google or Apple sign-in | "not set up", like a server without credentials |
| secret-token sources (gateways) | 501: the secrets stay on the real server |
| calls and messages between services (`envoyer requete vers … du serveur …`, `faire … sur … du serveur …`, `signaler`) | reported at startup with their file and line, and refused when reached |
| external components (`utiliser composant …`) | refused with their line: the machine only runs Humalis, without npm. Use `humalis developper` |

The machine only listens on `localhost`. For a real project (npm, database, publishing), the next
steps are still `humalis developper` and `humalis compile`.

For a 3d game, `humalis editer jeu.humalis` starts the same machine with, in addition, the scene editor at
`http://localhost:5174/__editeur`: see [scenery prepared in the scene
editor](#games-scenery-prepared-in-the-scene-editor).

The same machine runs in a browser: `dist/navigateur.js` exports `Machine` and `brancherApercu`, which
show the app in an iframe through a Service Worker (`SERVICE_WORKER_JS`, to serve at the site root).
This is what the site's playground uses.

When you like the site, compile it to the target you want:

```sh
humalis compile my-project.humalis --cible web --sortie my-project-web
```

The targets (`--cible`) are `web` (with `--statique`: a static site in HTML, CSS and JavaScript, with no
build), `apple`, `android`, `windows`, `linux`, `serveur` (server), `programme` (a command-line program;
with `--natif`, in machine code; with `--wasm`, in WebAssembly), `carte` (an electronic board), `ros2` and `godot` (a game as a Godot 4.6 project, see [part 42](#42-games-in-godot));
`--sortie` is the output folder. The [README](../README.en.md) explains how to run each generated project.

---

## 2. Writing rules

### One block, four spaces

A line ending with `:` opens a block. Everything inside the block is indented
by **4 more spaces**. Never use tabs.

```humalis
page "home" :
    titre "Welcome"
    section "Opening hours" :
        texte "Monday to Saturday"
```

### Quotes

Text that is displayed goes between quotes: `titre "Welcome"`. Without quotes,
it is a variable name: `texte firstname` shows what the variable `firstname`
contains.

To put a quote inside a text, write `\"`:

```humalis
page "quote" :
    titre "A quote"
    texte "She said \"hello\" as she came in."
```

### Accents are allowed, never required

`si age est supérieur ou égal à 18` and `si age est superieur ou egal a 18`
read the same. Write whichever you like.

### Small words

`le`, `la`, `les`, `un`, `une`, `des`, `de`, `du`, `à`, `au`, `aux`, `l'`,
`d'`… (French for "the", "a", "of", "to"…) make sentences read naturally.
Humalis ignores them where they change nothing: `quand l'utilisateur clique`
and `quand utilisateur clique` are the same. For that reason they cannot be
used as variable names.

### Comments

A `#` outside quotes starts a comment, up to the end of the line. It is for
humans; Humalis ignores it.

```humalis
# The home page of the site
page "home" :
    titre "Article #1"    # the # between quotes stays text
```

### Names

Variable names are written in lowercase, with `_` between words:
`item_count`. Language keywords (`si`, `page`, `quand`…) cannot be used as
names.

---

## 3. Pages

A page (`page`) is a screen. Everything is written inside a page.

```humalis
page "home" :
    titre "Welcome to my site"
    lien "Contact us" vers "contact"

page "contact" :
    titre "Contact us"
    texte "Write to us, we answer within a day."
```

The first page of the file is the home page. A page's name is used by links
(`vers "contact"`, "to contact") and for its address (`/contact`). Each page
has a main title (`titre`): it names the browser tab.

[Navigation](#20-navigation) explains chosen addresses, restricted pages,
sub-pages and the "not found" page.

---

## 4. Elements

An element is something visible on a page. Write its name, then its content
between quotes.

### Title, subtitle and text

```humalis
page "menu" :
    titre "Our menu"
    soustitre "Starters"
    texte "Soup of the day, seasonal salad."
    soustitre "Desserts" avec niveau 3
    texte "Apple pie, vanilla ice cream."
```

`soustitre` (subtitle) opens a part of the page (level 2 by default, up to 6).
Keep the levels in order, without skipping: screen readers use them to move
through the page.

Inside a block placed under a subtitle, a `soustitre` goes down one level on its
own: a card in a section becomes level 3. In a `section`, the first subtitle is
the section's title, even when it sits in its own block; every other subtitle of
the section goes down one level. `avec niveau` (with level) still lets you
choose.

```humalis
page "home" :
    titre "Home"
    section :
        soustitre "Our pages"
        grille :
            bloc :
                soustitre "Examples"
                texte "Six apps to try."
```

In a `titre`, `soustitre`, or `texte`, `{accent "…"}` highlights a few words
with the brand color. Screen readers and the browser tab still get plain text.

```humalis
page "offer" :
    titre "A {accent "simple"} offer"
    texte "Price: {accent "free"} forever"
```

`{a la ligne}` starts a new line inside a text. `{saut de ligne}` does the
same. The name of a page, a scene or a server, however, stays on a single line.
`\n` has no special meaning here: it is two characters, and `humalis verifier` points it out.

```humalis
page "hours" :
    titre "Opening hours"
    texte "Monday to Friday: 9 am to 6 pm{a la ligne}Saturday: 10 am to 1 pm"
```

### Lists

`liste :` makes bullets; `liste numerotee :` numbers each item. Each instruction in the block becomes one item.

```humalis
page "guide" :
    liste :
        texte "Install Node.js"
        texte "Create the project"
    liste numerotee :
        texte "Write the file"
        texte "Compile"
```

### Code within a sentence

In text, a piece of code goes between backticks, as in every documentation:
it shows in a monospace font, as written, quotes and braces included.
`{code "…"}` does the same.

```humalis
page "guide" :
    texte "Write `titre` to add a heading."
    texte "A text: `texte "Hello {firstname}"`."
```

### Code block

`code language :` copies the indented lines without interpreting them; the language is optional.

```humalis
page "guide" :
    code humalis :
        page "home" :
            titre "Welcome"
```

`avec animation frappe` ("with typing animation") writes the code letter by
letter, with a cursor; `avec animation frappe au defilement` waits until the
block scrolls into view. The real code stays in place while it types (screen
readers, Copy button), and it shows at once if the person asked to reduce
motion. On a phone, the code shows in full.

```humalis
page "home" :
    code humalis avec animation frappe :
        page "shop" :
            titre "Our products"
            bouton "Order"
```

### Table

A table has a caption, columns, and rows of equal width. A translation may follow each cell.

```humalis
langues :
    francais
    anglais

page "guide" :
    tableau "Commands" en anglais "Commands" :
        colonnes "Command", "Role" en anglais "Role"
        rangee "humalis compile", "builds the project" en anglais "builds the project"
```

### Image

```humalis
page "profile" :
    titre "My profile"
    image "photo.png" avec description "Profile photo"
```

Every image has a `description`: it is what a screen reader reads, and what
shows if the image does not load. A purely decorative image is written
`avec decoratif`.

### Button and link

```humalis
page "home" :
    titre "Home"
    bouton "Get started"
    lien "Learn more" vers "about"

page "about" :
    titre "About"
```

A link (`lien`) goes to a page (`vers "about"`) or to a web address
(`vers "https://example.com"`). An address starting with `/` and ending with a
file extension (`vers "/images/logo.svg"`, `vers "/press.pdf"`) goes to that
file of the site: it is kept as written. In an app (iPhone, Android, Windows),
the site is not inside the app: the link opens the file online, at the site's
address (`site :` block, `adresse` line); without it, the compiler warns. A
button (`bouton`) triggers an action (see [events](#14-events)).

A button can also go to a page, like a link, with the same parameters: it is a
real button that does `rediriger vers` (redirect) when clicked. Inside a form,
it goes to the page instead of sending the form. It then has no other click
event.

```humalis
page "home" :
    titre "Home"
    bouton "Resume" vers "reader"
    bouton "Volume 3" vers "volume" avec id 3

page "reader" :
    titre "Reader"

page "volume" avec parametre id :
    titre "Volume {id}"
```

Towards an `https://` address, the button opens the site: in a new tab on the
web, in the device's browser in the apps. The address's `{…}` read the page's
variables. A button opens `https://` only: an email, a phone number or an
`http://` address go through a link.

```humalis
page "series" :
    variable series = "Frieren"
    titre "Frieren"
    bouton "Buy volume 1" vers "https://example.com/frieren/volume-1"
    bouton "Search elsewhere" vers "https://example.com/search?q={series}"
```

Without quotes, `vers` reads the address from a variable or from a field of a
record (`fiche`):

```humalis
page "home" :
    variable site = "https://example.com"
    variable settings = fiche avec help "contact" et shop "https://example.com/shop"
    titre "Home"
    lien "Our website" vers site
    lien "Need help?" vers settings.help
    lien "The shop" vers settings.shop avec nouvel onglet

page "contact" :
    titre "Contact"
```

The address is read when the page is shown: if the variable changes, the link
follows. An address starting with `https://`, `http://`, `mailto:` or `tel:`
leaves the site; any other one (`"contact"`) is an address of the site. Any
other kind of address, such as `javascript:`, is dropped: the text stays,
without a link. The variable must hold a text.

A button can show only an icon: `bouton icone "fermer"`. It then needs a `nom`
(name). That is what a screen reader reads, and what the event targets. The icon
can change with a condition, without replacing the button:
`bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Play"` (see
[the value by choice](#the-value-by-choice)).

```humalis
page "calendar" :
    variable open = vrai
    titre "Calendar"
    bouton icone "fermer" avec nom "Close the calendar"
    quand l'utilisateur clique sur "Close the calendar" :
        changer open par faux
```

A component can receive an icon: its call gives it by name, or by a choice.

```humalis
composant "Shortcut" :
    parametre drawing
    parametre label
    ligne :
        icone drawing
        texte label

page "desk" :
    variable night = faux
    titre "Desk"
    Shortcut avec drawing "maison" et label "Home"
    Shortcut avec drawing ("lune" si night sinon "soleil") et label "Theme"
```

The parameter works wherever an icon is written: `icone drawing`, `bouton icone drawing avec
nom "Open"`, `texte label avec icone drawing`. An icon that does not exist is reported on the
line of the call.

A whole block can be clicked: give it a `nom`, then `cliquable` ("clickable"). It works with
`bloc`, `ligne` and `colonne`.

```humalis
page "planets" :
    variable vu = ""
    titre "Planets"
    pour chaque p dans ["Lune", "Mars"] :
        ligne avec nom "Open {p}" et cliquable :
            texte p
            bouton icone "corbeille" avec nom "Delete {p}"
            quand l'utilisateur clique sur "Delete {p}" :
                changer vu par "Deleted: {p}"
        quand l'utilisateur clique sur "Open {p}" :
            changer vu par "Opened: {p}"
    texte vu
```

The `nom` is what a screen reader reads and what the event targets. Tab reaches the block,
Enter opens it. A button, a link or a field inside keeps its own click.

A button whose text is too short to be understood alone (one letter, a sign)
gets a `description`: that is what a screen reader reads instead of the text.
The text stays visible, and the event still targets it.

```humalis
page "home" :
    titre "Home"
    bouton "E" avec description "Open the profile"
    quand l'utilisateur clique sur "E" :
        afficher "Profile"
```

`avec desactive` shows a button that cannot be clicked. With `si`, it follows a
condition: the button becomes clickable again as soon as the condition is false.

```humalis
page "cart" :
    variable cart = []
    titre "Cart"
    bouton "Pay" avec desactive si cart est vide et fond vert
    bouton "Pay in three instalments" avec desactive
```

`avec enfonce si …` (pressed) makes a two-state button, pressed while the
condition is true: screen readers announce whether it is pressed. Without `si`,
it stays pressed.

```humalis
page "editor" :
    variable bold = faux
    titre "Editor"
    bouton "B" avec description "Bold" et enfonce si bold
    quand l'utilisateur clique sur "B" :
        changer bold par non bold
```

On the web, the static site and the desktop app, the button carries
`aria-pressed` and an outline while pressed (CSS styles it with
`[aria-pressed="true"]`). On Apple it carries the "selected" trait and a light
background; on Android the "selected" trait; on Windows, Narrator reads its
state and the button takes the accent style.

The condition stops at the next `et`, which starts the next option. To combine
two conditions, put them in a `calcul` first, then simply write `desactive si`
followed by its name:

```humalis
page "order" :
    variable cart = []
    variable sending = faux
    calcul blocked = cart est vide ou sending
    titre "Order"
    bouton "Order" avec desactive si blocked
```

A disabled button stays visible, paler. `desactive` applies to a button and to
a field (see [Field](#field)).

In the same way, `avec style "…" si …` applies a style only while the condition
is true, and removes it as soon as it is false. The condition stops at the next
`et`. It works everywhere: the web, the static site, the desktop app, iPhone,
iPad, Mac, Android and Windows. One element can carry four of them.

```humalis
style "lit" :
    fond jaune

page "living" :
    variable night = faux
    titre "Living room"
    bouton "Light" avec style "lit" si night
    quand l'utilisateur clique sur "Light" :
        changer night par non night
```

A block, a row, a column, a grid or a section takes it too, before the colon:

```humalis
style "book" :
    fond blanc

style "night" :
    fond noir

page "reader" :
    variable night = faux
    titre "Reader"
    ligne avec style "book" et style "night" si night :
        texte "Page 112"
        texte "Page 113"
    bouton "Night mode"
    quand l'utilisateur clique sur "Night mode" :
        changer night par non night
```

### Field

A field (`champ`) is an area where people type. Its kind is written right
after `champ`:

```humalis
page "signup" :
    titre "Sign up"
    formulaire "signup" :
        champ "Name" avec obligatoire
        champ email "Email" avec indice "you@example.com"
        champ telephone "Phone"
        champ nombre "Age" avec minimum 0 et maximum 130
        champ date "Birth date"
        champ heure "Best time to call"
        champ mot de passe "Password"
        champ texte long "About you"
        champ adresse web "Website"
        bouton "Sign up"
    quand le formulaire "signup" est soumis :
        afficher "Welcome"
```

Each target picks the right input: the right keyboard on a phone, the right
field type in the browser. The kinds: `email`, `telephone`, `nombre` (number),
`date`, `heure` (time), `mot de passe` (password), `texte long` (long text),
`adresse web` (URL). A `mot de passe` field has its eye on every target: it shows what
is typed, and hides it again on submit. The options: `obligatoire` (required), `indice "…"` (the
grey hint of an empty field), and for a number `minimum` and `maximum`.

`champ code` is a code area: monospaced, no autocorrect or automatic capitals,
lines kept as typed. Tab writes four spaces (Humalis indentation), Shift+Tab
removes up to four at the start of the line, and Escape then Tab leaves the
field: the keyboard is never trapped. Screen readers read these instructions.

```humalis
page "workshop" :
    titre "Workshop"
    formulaire "query" :
        champ code "Query" avec valeur "select all"
        bouton "Run"
    quand le formulaire "query" est soumis :
        afficher "Query sent"
```

On Apple, Android and Windows it is a monospaced text area without autocorrect;
a tab typed on a keyboard becomes four spaces.

`avec desactive` shows a field that cannot be filled in. With `si`, it follows
a condition, like a button. Every kind of field accepts it, as do choices,
drop-downs and checkboxes:

```humalis
page "profile" :
    variable locked = vrai
    titre "Profile"
    formulaire "profile" :
        champ "Username" avec desactive
        champ email "Email" avec desactive si locked
        case a cocher "Newsletter" avec desactive si locked
        bouton "Save"
    bouton "Edit"
    quand l'utilisateur clique sur "Edit" :
        changer locked par faux
    quand le formulaire "profile" est soumis :
        afficher "Profile saved"
```

A disabled field stays visible, paler. In the browser, it keeps the usual
behaviour of a disabled field.

### Choices

```humalis
page "order" :
    titre "Order"
    variable countries = ["France", "Belgium", "Switzerland"]
    formulaire "order" :
        choix "Size" parmi ["S", "M", "L"] avec obligatoire
        liste deroulante "Country" parmi countries avec indice "Pick a country"
        case a cocher "I accept the terms" avec obligatoire
        bouton "Order"
    quand le formulaire "order" est soumis :
        si champ "Size" est egal a "L" :
            afficher "Large size"
        afficher "Order sent"
```

`choix` is a set of options, `liste deroulante` a drop-down list, `case a
cocher` a checkbox; `parmi` means "among".

The field's value is the chosen text. To show one text and keep another, write its `valeur` (value) after it:

```humalis
page "alert" :
    titre "Alert"
    liste deroulante "Severity" parmi ["High" valeur "high", "Low" valeur "low"]
    si champ "Severity" est "high" :
        texte "Someone will be told right away."
```

`avec interrupteur` ("with a switch") draws a checkbox as a sliding switch. It is the same
box: its value is `vrai` or `faux`, and the same events follow it. Apps show the system
switch, and a screen reader announces it as one.

```humalis
page "settings" :
    titre "Settings"
    case a cocher "Notifications" avec interrupteur
    si champ "Notifications" est vrai :
        texte "You will get one message a day."
```

The person reads "High"; the page compares and sends `high`. In an app in several languages, the value
does not change with the language:
`parmi ["High" en francais "Haute" valeur "high", "Low" en francais "Basse" valeur "low"]`.

---

## 5. Styles

An element's options are written after `avec` ("with"), joined by `et`
("and").

```humalis
page "home" :
    titre "Welcome" avec couleur bleu et taille grande
    titre "Centred" avec position centree
    bouton "Confirm" avec fond vert et texte blanc
    bouton "Cancel" avec fond gris et bordure arrondie
```

`couleur` is the text colour, `fond` the background, `taille` the size,
`bordure arrondie` rounded corners. The colours: `bleu` (blue), `vert`
(green), `rouge` (red), `orange`, `jaune` (yellow), `violet`, `rose` (pink),
`gris` (grey), `noir` (black), `blanc` (white). The sizes: `petite` (small),
`moyenne` (medium), `grande` (large). Your theme's colours work too (see
[the theme](#the-theme)).

### Naming an element

`nom "…"` gives an element a name, so an action can target it:

```humalis
page "login" :
    titre "Log in"
    texte "Logging in…" avec nom "waiting"
    bouton "Log in" avec fond vert et nom "login"
    quand la page se charge :
        cacher "waiting"
    quand l'utilisateur clique sur "login" :
        montrer "waiting"
```

### One design per platform

The logic stays the same; only the design changes. `sur apple` means iPhone, iPad and Mac,
`sur ios` iPhone and iPad, `sur macos` Mac, `sur android` Android phones and tablets,
`sur windows` the Windows application,
`sur application` every native app, `sur site` the web. A phrase aimed at another platform
has no effect, and the most precise one wins.

So each target can have its own style sheet: a shared CSS (without `sur`) is still
possible, but it is not required.

```humalis
utiliser style "./site.css" sur site
utiliser style "./iphone.css" sur ios
utiliser style "./mac.css" sur macos
utiliser style "./android.css" sur android
utiliser style "./windows.css" sur windows

page "accueil" :
    bouton "Commander" avec style "principal" et sur apple style "plein-ecran" et sur windows style "large"
    sur application :
        texte "Thanks for using the app"
    sur site :
        lien "Install the app" vers "installer"
```

On the Apple target, each `.class { … }` rule becomes SwiftUI. What has no equivalent
(`@media`, hover, compound selectors, free positioning…) is counted at compile time and listed,
with its reason, in `CSS-SUR-APPLE.md`. The Android and Windows targets do the
same, in `CSS-SUR-ANDROID.md` and `CSS-SUR-WINDOWS.md`. A `sur android` stylesheet can be
the only one the Android application reads; if there is also a shared CSS, the Android
stylesheet comes after it.

### A style written in the platform's own language

When the translated style is not enough, write it in the platform's language: SwiftUI for
Apple, XAML for Windows. The file extension gives its language, and `sur` says which
platform it is for. The file is copied as is: a new SwiftUI or WPF feature can be used the
same day, without waiting for Humalis.

```humalis
style "carte" :
    fond blanc
    arrondi 8

utiliser style "./styles/apple.swift" sur apple
utiliser style "./styles/windows.xaml" sur windows

page "vitrine" :
    bloc avec style "carte" :
        bouton "Acheter" avec style "bouton-principal"
```

On Apple, a style is a `ViewModifier` named `Style` followed by the style's name in
PascalCase (`carte` → `StyleCarte`, `bouton-principal` → `StyleBoutonPrincipal`):

```swift
import SwiftUI

struct StyleCarte: ViewModifier {
    func body(content: Content) -> some View {
        content.padding(16).background(.background.secondary, in: RoundedRectangle(cornerRadius: 12))
    }
}
```

On Windows, a WPF resource dictionary, one `<Style>` per style, keyed by the style's name.
`TargetType` says what it dresses: `Button` for a button, `TextBlock` for a text or a title,
`Border` for a frame (Humalis then wraps the element, a block for instance). To keep the
Windows 11 look, start from the system style with `BasedOn`. A style that sets a background
without a text color gets readable text (dark on a light background, light on a dark one), in
light and dark themes alike. For a button, Humalis also derives the hover and pressed colors
from its background; to choose them yourself, set the Fluent theme brushes
`ButtonBackgroundPointerOver`, `ButtonBackgroundPressed`, `ButtonForegroundPointerOver` and
`ButtonForegroundPressed` in `<Style.Resources>`.

```xml
<ResourceDictionary xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
                    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml">
    <Style x:Key="carte" TargetType="Border">
        <Setter Property="Background" Value="White"/>
        <Setter Property="CornerRadius" Value="12"/>
        <Setter Property="Padding" Value="16"/>
    </Style>
    <Style x:Key="bouton-principal" TargetType="Button" BasedOn="{StaticResource {x:Type Button}}">
        <Setter Property="Background" Value="SeaGreen"/>
    </Style>
</ResourceDictionary>
```

On its platform, the native style wins over the Humalis style or the CSS of the same name;
elsewhere nothing changes. A file for `sur ios` or `sur macos` only is added on top of the
translated style on that device, without replacing it. In a `dessinee pour` page, the
native style is added on top of the CSS drawing. An error in the file stops the project
build (Xcode, Gradle or `dotnet build`), with its line.

On Android, a style is a `Modifier` extension named like the style (`carte` → `carte`,
`bouton-principal` → `boutonPrincipal`), in a `.kt` file given with
`utiliser style "./styles/android.kt" sur android`. Humalis places the file in the app's
package: do not write a `package` line in it.

```kotlin
fun Modifier.carte(): Modifier = this
    .shadow(4.dp, RoundedCornerShape(12.dp))
    .background(Color.White, RoundedCornerShape(12.dp))
    .padding(16.dp)
```

A block dressed by a Kotlin style keeps the width of its content: add `.fillMaxWidth()`
to the style to make it full width. Under Compose, a button's color goes through its
parameters, not through a `Modifier`.

One block can target several platforms: join them with `et`.

```humalis
page "home" :
    titre "My calendar"
    sur site et macos :
        texte "Drag an appointment to move it."
    sur ios :
        texte "Tap an appointment to move it."
```

### A drawn page

`dessinee pour 1440 par 900`, after a page name, gives the size the page was
drawn for. In the Apple app, the page then follows its CSS to the point. On the
website and on Android, nothing changes.

- **On Mac**, the page keeps the width of the drawing and grows with the window, text
  included. To give it more room without enlarging it, write both:
  `page "home" en pleine fenetre dessinee pour 1280 par 820 :`. One CSS pixel is then one
  point, `@media` follows the window width, a page that is too tall scrolls, and the Mac
  title bar stays visible.
- **On Windows**, the size of the start page is the room the window gives it when it opens
  (never larger than the screen). Text then keeps its size.
- **On iPhone and iPad**, it renders as Safari would on the same device: one CSS
  pixel per screen point. `@media (min-width: …)` and `@media (max-width: …)`
  rules follow the real screen width, and change live when the device turns or
  the iPad screen is split. Content stays inside the safe area (notch, bottom
  bar) and the page background runs underneath. A page taller than the screen
  scrolls, and the keyboard never hides the field being typed in. A button or a
  link smaller than 44 points can still be tapped: its touch area grows, not its
  drawing.
- **Everywhere**, `@media (prefers-color-scheme: dark)` follows the device's dark
  mode, live.

The page starts from the same point as the website: the browser's default
margins (paragraphs, headings), Humalis's base stylesheet and the theme, then the
project's CSS. `box-sizing` is honoured. On iPhone, a page whose CSS reads
`env(safe-area-inset-top)` goes under the status bar (time, battery), like a
website with `viewport-fit=cover`, and `env(safe-area-inset-top)` is the height of
that bar: the page uses it to keep its text below, and an image can reach the top
of the screen. Only a reading that serves the page (a padding, a margin, a height)
takes it there: an element merely placed at the top of the screen
(`top: max(24px, env(safe-area-inset-top))`) is not enough, and the value is then 0.
On the left and right they are always 0. Each element sits in the same structure as on the website:
`main.humalis-page` around the page, `header.humalis-entete` for the sidebar,
`label.humalis-champ` around a field. Fields, drop-down lists, checkboxes and
forms therefore follow their CSS. On the website, a sidebar fixed to the left
leaves room through a margin on the page; in the app, the sidebar already sits
beside it, and that margin loses its width.

`env(safe-area-inset-bottom)` does the same at the bottom: the page reaches the edge of
the screen, and the value is the height of the home bar. When the keyboard opens, the page
stops at its edge: `100dvh` and `bottom: 0` follow it, and this value becomes 0.
`height: 100dvh` and `padding-bottom: max(10px, env(safe-area-inset-bottom))` therefore keep
a field ten points above the keyboard, on iPhone, iPad and Android.

An element fixed to the screen can react to the scroll direction, on iPhone, iPad, Mac and
Android, with the CSS of the web:

```css
html { container-type: scroll-state; }
.barre { position: fixed; bottom: 0; transform-origin: 50% 100%; transition: transform .3s, opacity .3s; }
@container scroll-state(scrolled: block-end) {
  .barre { transform: translateY(40%) scale(.8); opacity: .7; }
}
```

The bar folds when the page goes down and comes back when it goes up. In the app, it takes
eight points of travel to change direction, and the top of the page (the first twenty-four
points) counts as going up; a browser changes its mind at the slightest pixel. A browser that
does not know this rule yet, and Windows, keep the full bar. The longest duration written in
`transition` applies to the whole element, and "reduce motion" makes the change immediate.

An element can also follow the scroll point by point, with `animation-timeline: scroll()`: a
large title fades while the header gets its background.

```css
h1 { transform-origin: left top; animation: partir linear both; animation-timeline: scroll(); animation-range: 0 48px; }
@keyframes partir { to { opacity: 0; transform: translateY(-50%) scale(.6); } }
.entete { position: sticky; top: 0; animation: fond linear both; animation-timeline: scroll(); animation-range: 10px 60px; }
@keyframes fond { to { background-color: rgba(255, 255, 255, .8); backdrop-filter: blur(12px); } }
```

The app reads the start and the end (`from`, `to`) of `opacity`, `transform` (`translateY`,
`scale`), `width`, `height` and `background-color`, with a range in pixels. `backdrop-filter` becomes the
system glass on iPhone, iPad and Mac; on Android, the colour follows alone.

Written on the element itself, outside an animation, `backdrop-filter: blur(20px)` blurs what
passes behind it: with the system glass on iPhone, iPad and Mac (the radius changes nothing
there), with a real blur on Android 12 and later for a `position: fixed` element. Elsewhere,
the app makes the background almost opaque so that the text stays readable; Windows keeps the
colour as written.

Apple's real glass ("Liquid Glass", from version 26 of its systems) is written with Apple's
own property: `-apple-visual-effect: -apple-system-glass-material` for a button, which reacts
to the finger, and `-apple-system-glass-material-subdued` for a bar, which stays still. It
takes the shape of the element and replaces its background, border and shadow; elsewhere,
and on earlier versions, those are what people see. So write both.

`appearance: auto` gives a button with `enfonce` the system's own switch: Apple's on iPhone,
iPad and Mac, Android's on Android, in the color of `accent-color`. The site keeps the
drawing of the CSS. Write it in a stylesheet `sur ios`, for example.

An animation without scrolling plays when the element arrives, on iPhone, iPad, Mac and
Android:

```css
.nouveau { width: 212px; animation: etirer .4s cubic-bezier(.3, 1.4, .5, 1) .5s backwards; }
@keyframes etirer { from { width: 64px; } }
```

Every step of `@keyframes` is read, with the duration, the delay, the curve, the number of
times, the direction and what remains before and after (`backwards`, `forwards`, `both`). An
animation that has played does not start again when you come back to the page. With "reduce
motion", the element is shown as arrived. If an element has several animations, the first one
plays. Windows shows the element as arrived.

A component is drawn where it is called, as on the website, even when it keeps
data (variables, computations, events, fields, forms): each call follows the CSS
of its ancestors, and two calls with the same drawing share one view. Charts reuse
the website's geometry, and each of their parts follows its CSS
(`.humalis-graphique-courbe`, the grid, the legend). A window is the website's
`<dialog class="humalis-fenetre">`; `confirmer` and messages also follow
`.humalis-confirmation` and `.humalis-message`. CSS is read the way a browser reads
it: `:nth-child`, `:has`, `:is`, `[data-theme="sombre"]` (the theme chosen with
`changer theme`), `position: fixed` (placed on the screen) and `sticky`, `mask`
icons and backgrounds taken from the project's files (at their size and place:
`0 50% / 22px 22px`), `::before`, `::after` and `-webkit-line-clamp`. A class added by a condition (`avec style "lecture" si
lecture`) also changes the style of what the element contains (`.lecture .liste`)
and of what a `:has(.lecture)` targets, even inside a component that keeps data:
it follows the condition without losing what it keeps. An element hidden by CSS does
not receive touches. Text follows the size chosen in the settings of the iPhone, the
iPad or Android. The label of a required field is the website's `<span>`, the first
child of the `<label>`: `.humalis-champ > span:first-child` hides it, and VoiceOver
then reads that name on the input. An SVG (icon, background, mask) is read the way
a browser reads it: its groups pass on colour, stroke and placement, its `<style>`
counts, its gradients, blur and dashes are drawn, and its `@keyframes`
(`stroke-dashoffset`, `opacity`, `transform`) play, unless the person asks for less
motion. States are followed: `:hover` on Mac, `:focus`,
`:focus-within`, `:disabled`, and `[aria-pressed="true"]` for an `enfonce` button. What is
not carried over (an attribute the app does not have) is listed with its reason in `DESSIN-SUR-APPLE.md`, and an element the
CSS does not draw yet is reported by the compiler: nothing keeps the ordinary look
silently.

In every app, this CSS is also laid out the way a browser does it: tables
(`display: table`, `border-collapse`, `colspan`), newspaper columns (`column-count`),
right-to-left writing (`direction: rtl`), upright text (`writing-mode`), counters
(`counter-increment`) and every other row of a list (`:nth-child(even)`). Transitions,
the pressed state (`:active`) and the keyboard outline (`:focus-visible`) follow the
CSS. A window is placed against the button its CSS names (`anchor-name`,
`position-anchor`, `anchor(bottom)`) and can take its width (`anchor-size(width)`); so
can a `position: absolute` bubble in the same box as the button. On Android and Windows,
an open list follows `option` and `option:checked`; Mac and iPhone keep the system menu,
as their browsers do.

Effects are drawn on all three: conic and repeating gradients, repeated patterns
(`background-size`, `background-repeat`), text filled with a gradient
(`background-clip: text`), `filter`, `mix-blend-mode`, and `backdrop-filter` with its
real radius. Lists, the breadcrumb, tabs, a `deroulant`, an accordion and a carousel have
the same classes as on the website: `.humalis-onglet[aria-selected="true"]` styles the
open tab, `.humalis-deroulant-titre[aria-expanded="true"]` an unfolded title,
`list-style-type` the bullets. A carousel that moves by itself, a submenu and a
"menu d'options" keep the system element. The line of underlined text
(`text-decoration-color`, `-style`, `-thickness`, `text-underline-offset`),
`text-indent` and `text-wrap: balance` are followed; `text-align: justify` is on Android
and Windows, as SwiftUI cannot justify text.

`transform` follows the order you write it in, `skew()` and `matrix()` included; a move in
percent is written before a rotation. A scrollbar takes its colours (`scrollbar-color`) and
its thickness (`scrollbar-width: thin`) on Mac, Android and Windows; iPhone keeps its own,
like Safari. A `champ date` or a `champ heure` has the same box as the other fields, and the
system calendar opens next to it.

So are the person's accessibility settings: `prefers-contrast: more`,
`prefers-reduced-motion: reduce` and, on Windows, `forced-colors: active` pick their
rules as soon as the setting changes. Headings keep their level, and the menu, the header
and the footer are announced as such by VoiceOver, TalkBack and Narrator.

To check it, `node scripts/essai-apple-dessin.mjs page.humalis` measures the same
page on the website (in Chrome) and in the app (`--appareil "…"` for a simulator,
`--mac`, `--sombre`, `--web`), then compares where each element sits, to the
point.

Each device has its own CSS: `utiliser style "./ios.css" sur ios` only applies on
iPhone and iPad, `sur macos` only on Mac, and a shared CSS stays optional. The
`sur ios :` and `sur macos :` blocks of a drawn page, and `sur ios style "…"`
styles, follow the same rule. Pages that are not drawn keep their native look.

```humalis
utiliser style "./site.css"
utiliser style "./ios.css" sur ios

page "home" dessinee pour 1440 par 900 :
    titre "Dashboard" avec style "title"
    sur ios :
        texte "Welcome on iPhone"
```

With drawn pages, `barre laterale :` at the top of the file writes the sidebar
like a page: on Mac, and on iPad as long as the CSS shows it at that width. On
iPhone, or when the CSS hides it, the app keeps its native navigation. On the
other targets, it takes the header's place when the project has none; if there
is an `entete`, it steps aside.

```humalis
utiliser style "./desktop.css"

barre laterale avec style "sidebar" :
    lien "Dashboard" vers "home"
    lien "Customers" vers "customers"

page "home" dessinee pour 1440 par 900 :
    titre "Dashboard"

page "customers" dessinee pour 1440 par 900 :
    titre "Customers"
```

`utiliser icones "./icons.svg"`, at the top of the file, adds the project's own
drawings: each `<symbol id="bell">` in the file becomes an icon, used like the
others (`icone "bell"`, `bouton "Alerts" avec icone "bell"`).

### A style written in Humalis

`style "card" :` at the top of the file describes a style in French words, one
property per line. Apply it with `avec style "card"`, on an element or a block.

```humalis
theme :
    couleur marque "#4b42d6"

style "card" :
    fond blanc
    bord 1 gris clair
    arrondi 12
    espace interieur 16
    ombre douce

style "price" :
    couleur marque
    gras
    taille 20

page "shop" :
    titre "Shop"
    bloc avec style "card" :
        texte "Notebook"
        texte "€12" avec style "price"
```

The properties: `fond` (background), `couleur` (text colour), `bord` (border: a
width, then a colour), `arrondi` (corner radius), `espace interieur` (padding),
`marge` (margin), `ombre` (shadow: `douce`, `forte` or `aucune` for soft, strong
or none), `taille` (font size), `gras` (bold), `largeur maximale` (maximum
width), `largeur minimale` (minimum width) and `alignement` (`centre`, `gauche` or `droite`).

Sizes are in points. `arrondi`, `espace interieur` and `marge` take one to four
numbers, as in CSS.

A colour is a name (`bleu`, `gris`…), optionally followed by `clair` (light) or
`fonce` (dark), a theme colour, or a code in quotes (`"#1f5fbf"`). A theme colour
also follows dark mode.

The style becomes an ordinary CSS class. So it works on every target, phones
included.

### Your own CSS

A `style :` block at the top of the file holds ordinary CSS. Apply it with
`avec style "…"`:

```humalis
style :
    .big { font-size: 3rem; }
    .main { border: 2px solid navy; }

page "home" :
    titre "Welcome" avec style "big"
    bouton "Confirm" avec fond vert et style "main"
```

CSS can also come from a file: `utiliser style "./theme.css"` at the top of
the file. CSS applies to the web, static and desktop targets; mobile only
translates named styles (colour, background, size, position, border).

A form and a breadcrumb take a style too:
`formulaire "order" avec style "card" :`, `fil d'Ariane avec style "quiet" :`.

`humalis verifier` warns when a class used with `avec style` is missing from
the project's CSS and suggests a close name. It also warns when an
`!important` rule targets a `.humalis-…` class: remove `!important` or use
your own class.

---

## 6. Layout

### Blocks

- `section "…" :` a part of the page, with its heading;
- `bloc :` a box;
- `ligne :` elements side by side (a row);
- `colonne :` elements one below the other (a column);
- `grille :` cells that arrange themselves according to the screen width (a
  grid).

```humalis
page "home" :
    titre "The Corner Café"
    section "Our house" :
        texte "Seasonal cooking in the heart of the city."
        ligne :
            lien "See the menu" vers "home"
            lien "Book a table" vers "home"
    section "Our dishes" :
        grille avec colonnes 3 et espacement moyenne :
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Mushroom risotto"
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Vegetable tart"
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Fish of the day"
```

Block settings: `largeur` (width: `etroite` narrow, `large` wide),
`remplissage` (padding) and `espacement` (spacing): `petite`, `moyenne`,
`grande`; `colonnes` (columns), `ombre` (shadow: `legere` light, `moyenne`),
`bordure douce` (soft border), `repartition entre` (space between),
`alignement centre` (centred), `degrade bleu vers violet` (gradient), `colle`
(sticks to the top while scrolling).

### A page that fits the screen

`entete avec fixe :` (fixed header) keeps the header still: only the area below
scrolls, with its own scrollbar. `hauteur ecran` (screen height) makes a block
fill the screen under the header, and `defilement interne` (inner scrolling)
gives a block its own scrolling without moving the rest. Together they make a
documentation page: the table of contents and the text each scroll on their own,
without a line of CSS.

```humalis
entete avec fixe :
    lien "Home" vers "guide"

page "guide" :
    titre "The guide"
    ligne avec hauteur ecran :
        menu vertical avec defilement interne :
            lien "Install" vers "guide"
            lien "Pages" vers "guide"
        colonne avec defilement interne :
            texte "A long chapter that scrolls on its own."
```

On the static target, the scrollbar stays the window's. On a phone,
`hauteur ecran` takes the visible height of the page (under the navigation bar or
the header), and a `defilement interne` block scrolls on its own, under the finger. So it
does in the Windows application, with the wheel. On a phone, a tablet or Windows, an area
placed outside a `hauteur ecran` block stops at the visible height of the page.

### A thread that follows its end

People can widen a column: its edge, on the neighbour's side, can be dragged.

```humalis
page "messaging" :
    variable list_width = rien avec memorisee
    titre "Messaging"
    ligne :
        colonne avec largeur reglable dans list_width :
            texte "Conversations"
        colonne :
            texte "The open conversation"
```

Both areas share the row: when one grows, the other shrinks by as much. The variable receives the width in points. It starts
from the value you declare (`variable list_width = 600`), or from the style with `rien`. With `memorisee`, it comes back on
the next visit. On the keyboard, the arrows move the edge by 20 points, or 80 with Shift; a double click or the Home key
goes back to the start. A style gives each area its limits: `largeur minimale 320` (or `min-width` in
CSS), and `max-width: 50%` in CSS for half at most. The edge stops as soon as one of the two reaches its minimum. When the
blocks stack, the edge can no longer be dragged. This works on the web, on the desktop, and on iPhone, iPad, Mac, Android and Windows.

In an app, write the block directly inside a `ligne`, next to another one, and give its limits in points. A drawn page
(`dessinee pour 1440 par 900`) follows its CSS, except on Android. With a finger, a small mark stays visible on the edge, and a
double tap goes back to the start. Anywhere else, the block keeps the width of its style, and the compiler says so.

The screen reader reads the name of the block on its edge: `colonne avec nom "Width of the list" et largeur reglable dans
list_width :`. Without a name, it reads "Resize the panel". `aide "…"` (help) adds a hint, read after the name; it only goes
with `largeur reglable`:

```humalis
page "messages" :
    variable list_width = rien
    titre "Messages"
    ligne :
        colonne avec nom "Width of the list" et aide "Drag to resize; double-click to reset" et largeur reglable dans list_width :
            texte "Conversations"
        colonne :
            texte "The open conversation"
```

With a mouse, the edge only shows under the pointer or with the
keyboard. A style keeps it visible, with the same rule everywhere:

```css
.list > .humalis-largeur::after { opacity: .35; background: #888; width: 2px; }
```

In a drawn page, the app takes its opacity, colour and thickness; in an ordinary page, its opacity.

A conversation, a log: the most recent is at the bottom. `defilement interne depuis le bas`
(inner scrolling from the bottom) opens the area on its end and follows what is added.

```humalis
page "conversation" :
    variable messages = ["Hello", "Hello, how can I help?"]
    variable reponse = ""
    titre "Conversation"
    colonne avec hauteur ecran :
        colonne avec defilement interne depuis le bas :
            pour chaque m dans messages :
                texte m
            texte reponse
        formulaire "envoi" :
            champ "Message" avec obligatoire
            bouton "Send"
    quand le formulaire "envoi" est soumis :
        ajouter champ "Message" a messages
```

- **One more message, or a last message that grows** (an AI answer written bit by bit): the
  thread stays at the bottom.
- **The person scrolls up** to read again: nothing moves any more, even if the answer goes on.
- **They come back to the bottom**: the thread follows again.

Around the area, the block has a limited height (`hauteur ecran`): the other elements keep
theirs, and the thread takes the room that is left. It is the same on the web, the desktop,
iPhone, iPad, Mac, Android and Windows.

With a name, the area tells where the person is. `si "fil" est remonte :` (if "fil" is scrolled up) is true
as soon as they leave the end, and `aller en bas de "fil"` (go to the bottom of "fil") brings them back:

```humalis
page "conversation" :
    variable messages = ["Hello", "Hello, how can I help?"]
    titre "Conversation"
    colonne avec hauteur ecran :
        colonne "fil" avec defilement interne depuis le bas :
            pour chaque m dans messages :
                texte m
        si "fil" est remonte :
            bouton "Back to the end"
            quand l'utilisateur clique sur "Back to the end" :
                aller en bas de "fil"
```

### A text formatted by an AI

An AI answer comes with its marks: `**bold**`, `- list`, code blocks.
`avec mise en forme` (with formatting) reads them and shows the result.

```humalis
page "reponse" :
    variable reponse = "Here are **two** points:{saut de ligne}{saut de ligne}- read{saut de ligne}- write"
    titre "Answer"
    texte reponse avec mise en forme
```

| What is written | What is shown |
|---|---|
| `**text**` or `__text__` | in bold |
| `*text*` or `_text_` | in italics |
| text between two backticks | in a code font |
| a passage between two lines of three backticks | a code block, which scrolls sideways; on the web, a diff (`+ added`, `- removed`) shows its lines in colour |
| `- item`, `* item`, `1. item` | a list, with its nested lists |
| `# Title` to `###### Title` | a heading, placed under those of the page |
| `---` | a separating line |
| `\| Series \| Points \|`, then `\|---\|---:\|` | a table, which scrolls sideways if it is too wide; `:` puts a column on the right or in the centre |
| `[the guide](https://example.org)`, or the address alone | a link |

- **A text that is not finished yet can be read too.** While the answer is being written, an
  open bold or code block already applies, and no mark appears only to vanish afterwards.
- **Nothing in this text is executed.** HTML is shown as text. A link only opens in `https`,
  `mailto` or `tel`; any other becomes text. Images are ignored: the text cannot tell another
  server that it has been read.
- Quotes (`>`) stay as they are written.

The option goes on a `texte`, with the others: `texte m.contenu avec mise en forme et style
"bulle"`. The result is the same on the web, the desktop, iPhone, iPad, Mac, Android and
Windows.

### Depending on the device

```humalis
page "home" :
    titre "Home"
    sur telephone :
        bouton "Menu"
    sur tablette ou ordinateur :
        ligne :
            lien "The menu" vers "home"
            lien "Book" vers "home"
```

`sur telephone` (on phone), `sur tablette` (tablet), `sur ordinateur`
(computer).

### The theme

A `theme :` block at the top of the file sets the colours, fonts and mode
(light, dark or automatic) of the whole application:

```humalis
theme :
    couleur marque clair "#0e5a6b" sombre "#5fc3d6"
    couleur sable "#f3e9d2"
    police titres "Georgia"
    mode automatique
    largeur large

page "home" :
    titre "The Corner Café" avec couleur marque
    bouton "Book" avec fond sable et couleur marque
    bouton "Dark mode"
    quand l'utilisateur clique sur "Dark mode" :
        changer theme par sombre
```

`couleur marque clair "…" sombre "…"` names a colour (`marque`, "brand") with
a light (`clair`) and dark (`sombre`) value; `police titres` is the headings
font. Humalis checks contrast: a text colour too pale for its background is
reported at compile time.

Page width is not limited by default: the page takes the full width of the window.
`largeur etroite` (36 rem), `largeur normale` (48 rem) or `largeur large` (72 rem)
set a limit, and `largeur pleine` states explicitly that there is none.

Two colour names are reserved: `couleur fond` is the background of every page,
`couleur texte` their text. They are always written with both modes, and follow
the mode chosen with `changer theme` or `basculer theme`. On the web they are
`--humalis-page` and `--humalis-encre`; Apple, Android and Windows apps use the
same ones. Humalis checks that the text is readable on that background.

```humalis
theme :
    couleur fond clair "#F4F6F8" sombre "#0A0C0F"
    couleur texte clair "#0A0C0F" sombre "#E6EAEE"

page "home" :
    titre "Home"
    texte "The background and text follow the theme."
```

A font can be shipped with the site, without relying on an outside service:
`police titres "Space Grotesk" depuis "./polices/space-grotesk.woff2"` (`.woff2`,
`.woff`, `.ttf` or `.otf` files).

A font often has one file per weight. `graisse` ("weight") says which one the file
holds, from 100 to 900 (400: normal, 700: bold; 400 when omitted). A font without a
role is added to the others: the same one in another weight, or another one that the
style names with `font-family`.

```text
theme :
    police titres "Atelier" graisse 500 depuis "./polices/atelier-500.ttf"
    police texte "Atelier" depuis "./polices/atelier-400.ttf"
    police "Atelier" graisse 600 depuis "./polices/atelier-600.ttf"
    police "Carnet" depuis "./polices/carnet.ttf"

style :
    .price { font-weight: 600; }
    .quote { font-family: "Carnet", serif; }
```

Each text takes the file of its weight, or the closest one, on the web and in the apps.
Write `font-weight: 600` and the real semi-bold is shown, not a thickened normal.

Visitors can also switch themes. `basculer theme` ("toggle theme") switches to
the opposite of the theme being shown, and `si theme est sombre :` (or `clair`)
reacts to the theme on screen:

```humalis
theme :
    mode automatique

page "home" :
    titre "Home"
    bouton "Change theme"
    quand l'utilisateur clique sur "Change theme" :
        basculer theme
    si theme est sombre :
        texte "Good evening"
    sinon :
        texte "Good day"
```

The button that switches themes can show the sun or the moon: it is the same
button, whose icon and spoken name follow the theme.

```humalis
theme :
    mode automatique

entete :
    bouton icone ("soleil" si theme est sombre sinon "lune") avec nom "Theme" et description ("Switch to light" si theme est sombre sinon "Switch to dark")
    quand l'utilisateur clique sur "Theme" :
        basculer theme

page "home" :
    titre "Home"
```

`si theme est automatique :` tells whether the theme still follows the
device's: neither the visitor (`changer theme par clair`) nor the project
(`mode clair`) has set one. Handy to show the current choice in settings:

```humalis
theme :
    mode automatique

page "settings" :
    titre "Settings"
    bouton "Follow the device"
    quand l'utilisateur clique sur "Follow the device" :
        changer theme par automatique
    si theme est automatique :
        texte "The theme follows the device."
    sinon :
        texte "Theme chosen."
```

### Shared header and footer

`entete :` (header) and `pied :` (footer) appear on every page. A page can
leave them out with `sans entete` or `sans pied`. With a header, Humalis adds a
"Skip to content" link on its own, hidden until the keyboard reaches it: it lets
keyboard users jump past the header.

```humalis
entete avec colle :
    ligne avec repartition entre :
        lien "The Corner Café" vers "home"
        lien "The menu" vers "menu"

pied :
    texte "Open Monday to Saturday"

page "home" :
    titre "Welcome"

page "menu" :
    titre "The menu"

page "login" sans entete et sans pied :
    titre "Log in"
```

---

## 7. Interface elements

Everything a complete site needs, without installing anything.

```humalis
page "product" :
    variable rating = 3
    variable quantity = 1
    variable upload = 40
    calcul total = quantity * 24
    titre "Desk lamp"
    ligne :
        icone "panier" avec taille grande et description "Cart"
        badge "New" avec fond vert
        avatar "Sam Taylor"
    etoiles rating avec modifiable
    compteur quantity avec minimum 1 et maximum 10 et description "Quantity"
    texte "Total: {total en euros}"
    progression upload avec pourcentage et maximum 100
    chargement "Loading reviews…"
    code qr "https://example.com/lamp" avec taille petite et description "Link to this product"
    bouton "Add to cart" avec icone "plus"
```

`icone` (icon), `badge`, `avatar`, `etoiles` (star rating, `modifiable` lets
people rate), `compteur` (quantity stepper), `progression` (progress bar),
`chargement` (loading indicator), `code qr` (QR code).

A progress bar's `maximum` can come from a value: a variable, a record's field
or a calculation. The bar follows that value; a maximum of 0 leaves it empty.

```humalis
page "series" :
    variable series = fiche avec title "Frieren" et volumes 13
    variable read = 4
    titre "Frieren"
    progression read avec maximum series.volumes et pourcentage et description "Volumes read"
```

An avatar that has a `nom` (name) can be clicked: it becomes a button, and a
screen reader reads that name. The event targets the name.

```humalis
page "home" :
    titre "Home"
    avatar "Sam Taylor" avec nom "Open the profile"
    quand l'utilisateur clique sur "Open the profile" :
        afficher "Sam's profile"
```

For an audio or video player, the icons `lecture` (play), `pause`, `reculer`
(rewind), `avancer` (fast forward), `sous-titres` (captions), `plein-ecran`
(full screen) and `marque-page` (bookmark):

```humalis
page "player" :
    titre "Episode 1"
    ligne :
        bouton icone "reculer" avec nom "Back 10 seconds"
        bouton icone "lecture" avec nom "Play"
        bouton icone "avancer" avec nom "Forward 10 seconds"
        bouton icone "sous-titres" avec nom "Captions"
        bouton icone "plein-ecran" avec nom "Full screen"
```

### Tabs, collapsible sections and carousel

```humalis
page "help" :
    titre "Help"
    onglets :
        onglet "Delivery" avec icone "document" :
            texte "Delivered in three working days."
        onglet "Returns" :
            texte "Thirty days to change your mind."
    deroulant "How do I order?" :
        texte "Add a product to your cart, then confirm."
    accordeon :
        deroulant "Cancellation" avec ouvert :
            texte "Up to 24 hours before shipping."
        deroulant "Payment" :
            texte "By card or bank transfer."
    carrousel avec automatique 5 et visibles 1 :
        image "room.jpg" avec description "The dining room"
        image "terrace.jpg" avec description "The terrace"
```

`onglets`/`onglet` (tabs), `deroulant` (collapsible section, `ouvert` = open),
`accordeon` (accordion), `carrousel` (carousel: `automatique 5` turns every 5
seconds, `visibles 1` shows one item at a time).

### Native components

These phrases describe an intent. Each platform uses its real component, and the web a simple
equivalent.

| Phrase | iPhone and iPad | Mac | Android | Web |
|---|---|---|---|---|
| `onglets de l'application :` then `onglet "A" vers "accueil" avec icone "maison"` | tab bar | sidebar | bottom tab bar | menu |
| `groupe "Team" :` then its `onglet` lines, indented, inside `onglets de l'application` | flat tabs | flat list | flat tabs | heading in the menu |
| `onglets de l'application avec barre laterale "MySidebar" :` | no effect | sidebar drawn by the Swift view `MySidebar`, which gets the page as its content | no effect | no effect |
| `onglet "Explorer" vers "explorer" sur ios` (or `sur site et macos`…) | the tab only exists on these platforms (same names as `sur … :`) | same (sidebar) | same | same (menu) |
| `onglets de l'application avec barre seulement sur les onglets :` | the tab bar hides on a page pushed on top | no effect | the bottom bar hides outside the tabs | no effect |
| `recherche dans q avec indice "…"` | native search | native search | field | field |
| `action en glissant "Delete" :` inside a `pour chaque` | swipe the row | right-click | swipe the row | button |
| `actualiser en tirant :` | pull to refresh | button in the toolbar | pull to refresh | button |
| `menu d'options :` then `option "Copy" :` under an element | long press (under a button with no action: on tap) | right-click (under a button with no action: on click) | long press | drop-down menu |
| `formulaire "x" en reglages :` then `groupe "Profile" :` | Settings-style form | grouped form | form | form |
| `etat vide "Nothing" avec icone "boite" et description "…"` | empty screen | empty screen | empty screen | block |
| `avec fond translucide` | glass or material | glass or material | veiled background | blur |
| `table l :` then `colonne "Total" avec c.total` | rows | table | rows | rows |
| `menu de l'application "File" :` then `commande "N" avec raccourci "cmd+n" :` | shortcuts (iPad) | menu bar | “⋮” menu and shortcuts | refused |
| `page "x" en reglages :` | page | Settings window | page | page |
| `page "x" en pleine fenetre :` | page up to the edges | page up to the edges | page | page (no effect) |
| `page "x" dessinee pour 1440 par 900 :` | its CSS to the point, at the screen width | its CSS to the point, scaled to the window | page (no effect) | page (its CSS) |
| `barre d'outils :` | top bar | toolbar | row | row |

A tab can have its name in every language, and a number on its icon:

```humalis
langues : francais, anglais

variable non_lus = 0 avec partagee

onglets de l'application avec barre seulement sur les onglets :
    onglet "Accueil" en anglais "Home" vers "accueil" avec icone "maison"
    onglet "Messages" en anglais "Inbox" vers "messages" avec icone "message" et badge non_lus

page "accueil" :
    titre "Accueil" en anglais "Home"

page "messages" :
    titre "Messages" en anglais "Inbox"
```

- `et badge …` shows a number or a short word. Nothing, 0 and an empty text show nothing;
  above 99, it reads "99+". It changes by itself with the data.
- The icon can come from the project (`utiliser icones`). If the file also has
  `<symbol id="…-plein">`, that drawing is the one of the open page.
- On iPhone, this is the system's bar, with its animations. In a drawn app, Android has a
  bar that floats over the page, and its pill slides from one tab to the next;
  `env(safe-area-inset-bottom)` counts this bar on both.
- Tabs that are all `sur ios et android` are for the phone only: no menu is added to the
  site or the Mac, and a tablet keeps the navigation of its pages.

In a `dessinee pour` page, `action en glissant "Delete" avec icone "corbeille" :` makes the row
follow the finger, on iPhone, iPad and Android: its action appears underneath, within the
row's corners. Past a third of the width, the device vibrates, and releasing plays the action;
releasing earlier puts the row back. With several actions, they stay open to choose from.
`action en glissant vers la droite "Mark as read" avec icone "coche" :` does the same on the other
side, in every page. On the
same row, do not also write `quand l'utilisateur glisse vers la gauche`: both would play.

An action can follow the state of its row: write it in a `si`, with the other one in the
`sinon`. In a drawn page, the left action takes the red of the theme (`couleur rouge
"#c8102e"`), and the right one the `accent-color` that the CSS gives to the row, or else the
`marque` colour of the theme. The icon is white or black, whichever reads best.

The application menu has no web equivalent: the compiler refuses it.

On Windows, `page "x" en pleine fenetre` also reaches the edges, with no margin, limited width
or back button (Alt+← still goes back). There, `page "x" dessinee pour 1280 par 820`
gives the window size when it opens.

### Breadcrumb and menu

```humalis
page "home" :
    menu :
        lien "Home" vers "home"
        lien "The menu" vers "menu"
    titre "Home"

page "menu" :
    fil d'Ariane :
        lien "Home" vers "home"
        texte "The menu"
    titre "The menu"
```

`fil d'Ariane` is a breadcrumb. In a `menu`, the link to the current page is
marked as active. The links of a menu wrap when space runs out. A `menu
vertical :` stacks its links in a column and never starts a second column: a
table of contents with a limited height scrolls. It combines with `repliable`
(`menu vertical repliable :`).

```humalis
page "guide" :
    titre "The guide"
    menu vertical :
        lien "Install" vers "guide"
        lien "Pages" vers "guide"
```

A `menu repliable :` (collapsible menu) folds behind a burger button (named
"Menu" for screen readers) on a small screen (phone); the icon turns into a cross
while the menu is open. Choosing a link, tapping outside or pressing Escape
closes it. On a large screen it stays open:

```humalis
page "home" :
    menu repliable :
        lien "Home" vers "home"
        lien "The menu" vers "home"
        lien "Book" vers "home"
    titre "Home"
```

A `deroulant` (drop-down) placed in a menu becomes a submenu: its title opens a
list of links.

```humalis
entete :
    menu repliable :
        lien "Home" vers "home"
        deroulant "Resources" :
            lien "Documentation" vers "documentation"
            lien "Help" vers "help"
            lien "Service status" vers "https://status.example.com"
        lien "Contact" vers "contact"

page "home" :
    titre "Home"

page "documentation" :
    titre "Documentation"

page "help" :
    titre "Help"

page "contact" :
    titre "Contact"
```

- On the website, the list opens under the title, on click or from the keyboard:
  the down arrow goes to the first link, the arrows move from link to link,
  Escape closes it and gives focus back to the title. A click outside closes it,
  and only one submenu is open at a time. In a `menu vertical`, or in a folded
  menu on a small screen, it unfolds in place.
- The link of the current page carries `aria-current`, and the submenu that holds
  it the `humalis-actif` class. The site's CSS sets the look:
  `.humalis-sous-menu`, `.humalis-sous-menu-bouton`, `.humalis-sous-menu-liste`.
- On iPhone, iPad and Mac it is a real system menu, with the current page
  checked, and a collapsible section in the sidebar. On Android, a drop-down
  menu; on Windows, a menu opened by an arrow button. In a `menu vertical`, a
  collapsible section.
- A submenu holds only links, on a single level, and opens on click.

### Another site's page: `vue web`

`vue web` (web view) shows another site's real page inside the app: a service's
sign-in page, an online reader. The app never sees what is typed there (a
password stays between the person and the site) and adds no script to the page.
The site keeps its session from one opening to the next, as in a browser.

```humalis
page "abonnement" :
    titre "Sign in to the service"
    vue web "https://exemple.fr/connexion" avec description "Service sign-in page" et hauteur ecran et nom "service"
    quand la vue web "service" change d'adresse :
        afficher "Page: {adresse}"
```

- The address is written in full, starting with `https://`: an `http://` address
  written in the program is refused at compile time. It can also come from a
  variable (`vue web chapitre`); an address that is not `https://` does not open.
- `description` is required: it names the frame for screen readers.
- `hauteur ecran` (screen height) gives the web view the full height of the
  screen; without it, it has a medium height.
- `nom` (name) lets you target it: `quand la vue web "service" change d'adresse :`
  (when the web view changes address) runs after each page opened inside it, and
  `adresse` holds the new address there (to remember reading progress, for
  example).

| Target | What the web view becomes | `change d'adresse` |
|---|---|---|
| iPhone, iPad and Mac | `WKWebView`, session kept by the system | yes |
| Android | `WebView`, cookies kept | yes |
| Web, static site, desktop | a frame (`<iframe>`) with reduced rights, and an "Ouvrir le site" (open the site) link below it | no: compilation warns |
| Windows | not yet: compilation stops and gives the line | — |

On the web, many sites refuse to be shown inside another site's frame: the
"Ouvrir le site" link then opens the page in a new tab. A browser also never
lets a page read the address of another site shown in a frame: `change d'adresse`
never happens there, and compilation says so with a warning. On the static site,
the frame goes back to its starting address when the page redraws after an
event.

### A document from the program: `vue document`

`vue document` (document view) shows a document written by the program (HTML)
in an isolated frame: an email preview, rich content from an API, a letter
before printing.

```humalis
page "letter" :
    variable template = "<h1>Hello</h1><p>Your order has shipped.</p>"
    titre "Email preview"
    champ texte long "Template" avec valeur template
    quand l'utilisateur arrete d'ecrire dans "Template" :
        changer template par champ "Template"
    vue document template avec description "Email preview" et hauteur ecran
```

- Always: no network (only `data:` images, fonts and sounds, and the document's
  own styles), no form submission, no new window, no access to the page, its
  cookies or its storage.
- A link in the document leads nowhere, not even an anchor (`#bottom`): the
  frame never leaves the document, and nothing is sent to another site.
- No scripts by default. `avec scripts` lets the document's own scripts run,
  still without network. The site then gets a relay page,
  `humalis/apercu.html`, with its own content policy in `_headers`.
- When the text changes, the frame shows a new document.
- `description` is required; `hauteur ecran` and `nom` work as for `vue web`.

| Target | What the document view becomes |
|---|---|
| Web, static site, desktop | an isolated frame (`sandbox`), the policy at the top of the document |
| iPhone, iPad and Mac | `WKWebView` with no kept storage or navigation, JavaScript only `avec scripts` |
| Android | `WebView` with no network (`blockNetworkLoads`) or files, JavaScript only `avec scripts` |
| Windows | not yet: compilation stops and gives the line |

---

## 8. Images, sound and motion

### Images

```humalis
page "gallery" :
    titre "Gallery"
    image "shopfront.jpg" avec description "The shop front" et proportions 16 sur 9 et prioritaire
    image "pattern.svg" avec decoratif
```

`proportions 16 sur 9` (16 by 9) reserves the image's space before it loads
(the page does not jump). `prioritaire` (priority) loads it first: keep it for
images at the top of the page.

`et zoom` lets the image be enlarged: pinch, or double tap (double tap again to go back);
on a computer, Ctrl + wheel or double click. From 1 to 4 times; enlarged, it moves with the
finger, and returns to its size when its address changes (the next page of a reader).

#### A whole folder of images

Humalis copies into the site and the apps every image whose path is written out
in full. When the path comes from a variable, a record or a parameter, it cannot
guess it: `utiliser dossier` (use folder) then copies the whole folder, at the
same path.

```humalis
utiliser dossier "./images"

page "bibliotheque" :
    titre "Bibliothèque"
    variable couverture = "images/couvertures/tome-1.jpg"
    image couverture avec description "Couverture du tome 1"
```

Only media are copied (images, sounds, videos, fonts), subfolders included. The
folder is looked for next to the program; a missing folder, or one over 200 MB,
is refused with its line.

An image path read from a variable or from the data always starts at the root
of the site, whatever the page's address: under `/fiche/frieren`,
`"images/x.jpg"` and `"/images/x.jpg"` are the same file. An `https://…`
address, or an image picked in the page, stays as it is.

### Sound

```humalis
page "listen" :
    titre "Listen"
    audio "excerpt.mp3" avec description "Concert excerpt, two minutes"
    audio "interview.mp3" avec description "Interview with the chef" et transcription "Hello and welcome."
```

A sound never starts on its own. Speech has its `transcription`, for people
who cannot hear it.

**`avec onde`** (with a wave) replaces the device's player with a drawn one: a round button, the wave of the sound, the
time and the speed. Touch the wave to move forward.

```humalis
page "listen" :
    titre "Listen"
    audio "interview.mp3" avec onde et description "Interview with the chef"
```

- The wave is read from the sound. A sound from another site that cannot be read keeps a flat line, and plays the same.
- `jouer le son` of a sound shown this way goes through its player. Only one player plays at a time.
- Played to the end without a pause, the player carries the `data-fini` attribute: a style can remove it
  (`.humalis-lecteur-onde[data-fini] { display: none; }`). It takes the color of the text around it.
- **Targets**: web and desktop. Apple, Android and Windows show their usual player, with a warning.

A sound started by `jouer le son` (play the sound) can be followed and stopped: `si un son joue :` (if a
sound is playing) and `arreter le son` (stop the sound).

```humalis
page "accueil" :
    titre "The bell"
    bouton "Ring"
    quand l'utilisateur clique sur "Ring" :
        jouer le son "bell.mp3"
    si un son joue :
        bouton "Silence"
        quand l'utilisateur clique sur "Silence" :
            arreter le son
```

### Video

```humalis
page "workshop" :
    titre "The workshop"
    video "workshop.mp4" avec commandes et description "A tour of the workshop, one minute"
    video "recipe.mp4" avec commandes et description "The bread recipe" et transcription "Mix the flour and the water." et boucle
```

A video needs `avec commandes`: it has its play and pause buttons, and never
starts on its own. Its `description` is required too: it names the player for
screen readers.

`transcription` adds the text of what is said; `boucle` (loop) restarts the
video at the end. Accepted formats: `.mp4`, `.webm`, `.mov` and `.m4v`.

### Motion

```humalis
page "home" :
    titre "The Corner Café" avec animation apparition
    texte "Seasonal cooking." avec animation montee et delai court
    bouton "Book" avec transition douce et effet agrandi
    bloc avec animation montee au defilement et effet leve :
        texte "Appears when you scroll to it."
```

Animations: `apparition` (fade in), `montee` (slide up), `agrandissement`
(grow); `au defilement` plays it when scrolled into view. Hover effects:
`agrandi` (grow), `leve` (lift). Humalis respects the person's "reduce motion"
setting.

On a block, `et en cascade` ("and in a cascade") makes its children appear one
after another:

```humalis
page "home" :
    titre "Our dishes"
    grille avec animation montee au defilement et en cascade :
        texte "Soup of the day"
        texte "Risotto"
        texte "Apple pie"
```

Motion can be set precisely:

```humalis
page "home" :
    titre "The Corner"
    texte "The volume" avec animation montee depuis 20 et ressort et delai 120 ms
    texte "The ribbon" avec animation descente depuis 15 et delai 900 ms
```

- `animation descente`: the element comes down from above (the opposite of `montee`).
- `depuis 20` ("from 20"): the distance of the movement, in points (16 without it),
  from 1 to 400. It follows the animation's name, or stands alone: `et depuis 20`.
- `ressort` ("spring"): the arrival overshoots slightly, then settles. Not with
  `apparition`, which does not move.
- `delai 120 ms`, `delai 1 seconde`: the exact delay (10 seconds at most), next to
  `delai court`, `moyen` and `long`.

### The app's opening

```humalis
theme :
    couleur fond clair "#F4F6F8" sombre "#0A0C0F"

ouverture pendant 1,8 secondes :
    image "logo-tome.svg" avec description "The logo" et animation montee depuis 20 et ressort et delai 100 ms
    image "logo-ruban.svg" avec decoratif et animation descente depuis 15 et delai 950 ms

page "accueil" :
    titre "Welcome"
```

`ouverture pendant … :` ("opening for …") plays once at launch, above the first
page, on the page background, then goes away. Its elements are **stacked** in the
middle of the screen, in a frame of 62 % of the shorter side (360 points at most):
images cut from the same frame fit back together exactly. In the last 300
milliseconds, everything rises a little and fades out.

- The duration goes from 0.5 to 3 seconds: longer, the opening makes people wait at
  every launch.
- One opening per app. For a light and a dark image: `si theme est sombre :` inside
  the opening.
- "Reduce motion": a simple fade, 0.6 second at most.
- Its color, when it is not the page color, goes in the stylesheet:
  `.humalis-ouverture { background: #E1262D; }`. On iPhone, iPad and Android, the screen
  the system shows before the app takes the same one. `display: none` removes the
  opening, for example in a stylesheet `sur site` or `sur macos`.
- Played on iPhone, iPad, Mac, Android, the web and the desktop app (once per session);
  not yet on Windows, and the compiler says so. On Android, its images are .png, .jpg or
  .webp files.

### Games: the scene

A scene is an area you draw in, with its own coordinates. It keeps its proportions and
follows the width of the page; its shapes are redrawn when what they read changes. It
also serves for free drawing, without a game.

```humalis
page "dessin" :
    variable x = 120
    titre "Un soleil"
    scene "ciel" de 400 par 300 avec description "Un soleil au-dessus d'une colline" et fond "#bfe3ff" :
        cercle a x, 90 de rayon 50 avec couleur jaune
        rectangle a 0, 220 de 400 par 80 avec couleur vert
        ligne de 0, 220 a 400, 220 avec couleur "#1d6b2f"
        texte "Bonjour" a 20, 20 avec couleur noir et taille grande
```

- `scene "name" de 800 par 600 avec description "…" :`: the description is required,
  as for a video; `fond` (the background) is optional (transparent without it).
- The shapes: `rectangle a x, y de L par H`, `cercle a x, y de rayon r`,
  `ligne de x1, y1 a x2, y2`, `image "hero.png" a x, y de 32 par 32` and
  `texte "…" a x, y`. For a rectangle, an image or a text, x and y are the top-left
  corner; for a circle, the centre. y goes down.
- The settings: `avec couleur …` (a name, or `"#e63946"`), `avec rotation 30 degres`
  (a plain number is read in degrees), `avec opacite 0,5`, and for an image
  `avec case etape sur 4`: the cell shown from a sheet of 4 images side by side (after
  the last one, it starts again). A text takes `avec taille petite`, `normale`,
  `grande` or `tres_grande`.
- `pour chaque`, `si` and `variable` can be written in a scene.

### Games: a chaque image

```humalis
type brique :
    x : nombre
    y : nombre
    largeur : nombre
    hauteur : nombre

page "jeu" :
    variable raquette = fiche avec x 350 et y 560 et largeur 100 et hauteur 12
    variable balle = fiche avec x 400 et y 300 et rayon 8 et vx 240 et vy -240
    variable briques = [brique avec x 40 et y 40 et largeur 70 et hauteur 20]
    variable points = 0
    variable en_jeu = vrai
    titre "Casse-briques"
    texte "Points : {points}"
    scene "terrain" de 800 par 600 avec description "Le terrain du casse-briques" et fond "#101820" :
        rectangle a raquette.x, raquette.y de raquette.largeur par raquette.hauteur avec couleur blanc
        cercle a balle.x, balle.y de rayon balle.rayon avec couleur "#ffd23f"
        pour chaque b dans briques :
            rectangle a b.x, b.y de b.largeur par b.hauteur avec couleur rouge
    a chaque image tant que en_jeu est vrai :
        si la touche "gauche" est enfoncee :
            changer raquette.x par raquette.x - 400 * ecart
        changer raquette.x par raquette.x + 400 * axe horizontal de la manette * ecart
        changer balle.x par balle.x + balle.vx * ecart
        changer balle.y par balle.y + balle.vy * ecart
        si balle touche raquette :
            changer balle.vy par -(valeur absolue de balle.vy)
            jouer le son "rebond.wav" avec volume 0,6
        variable cassees = briques qui touchent balle
        changer points par points + nombre de cassees
        changer briques par briques qui ne touchent pas balle
    quand l'utilisateur touche "terrain" :
        changer raquette.x par point.x - 50
```

- `a chaque image :` ("at each frame") runs **exactly 60 times per second** on every
  device: a fast screen does not go faster, a device that falls behind catches up to 5
  steps per frame, then slows down. `ecart` is the duration of one frame in seconds
  (1/60): `x + 300 * ecart` moves 300 per second. With `hasard … avec la graine`, a game
  replays identically on every target.
- `a chaque image tant que en_jeu est vrai :` stops with its condition and starts again
  when it becomes true. The game pauses when the app is hidden and stops when you leave
  the page. One per page, at the top level, in a page that has a scene; it never waits
  (no request, no duration).
- Held keys: `si la touche "gauche" est enfoncee :` (a letter, a digit, `espace`,
  `entree`, `echap`, `tab`, `haut`, `bas`, `gauche`, `droite`, `maj`, `controle`,
  `alt`). A single press stays `quand l'utilisateur appuie sur "espace" :`.
- The gamepad: `si le bouton "a" de la manette est enfonce :` (buttons `a`, `b`, `x`, `y`,
  `haut`, `bas`, `gauche`, `droite`, `epaule gauche`, `epaule droite`,
  `gachette gauche`, `gachette droite`, `menu`), `axe horizontal de la manette` and
  `axe vertical de la manette` (from -1 to 1, the left stick then the D-pad; downwards
  the vertical axis is positive, like y). `de la manette 2` for a second player.
- The finger (or the mouse): `quand l'utilisateur touche "terrain" :` when it lands,
  and `si l'utilisateur touche "terrain" :` while it touches; `point.x` and `point.y`
  give its position, in the scene's coordinates.
- Collisions: `si balle touche raquette :` (edges included), `briques qui touchent balle`,
  `briques qui ne touchent pas balle`. A shape is a record with `x` and `y`, and
  `largeur` and `hauteur` (a rectangle) or `rayon` (a circle).
- Sounds: `jouer le son "rebond.wav"` (several can overlap; `avec volume 0,5`),
  `jouer la musique "theme.mp3" en boucle`, `arreter la musique`. Nothing plays before
  the person's first gesture. Formats: .wav, .mp3, .m4a, .aac (.ogg does not play on
  iPhone).
- Games are produced for the web and the desktop (Humalis engine), iPhone, iPad and
  Mac, Android and Windows. The static site refuses them with a clear sentence. The [breakout example](../exemples/jeux/casse-briques.humalis) plays a
  whole game; `npm run essai:jeux` plays it in Chromium.

### Games: the camera, tiles and movement

A world larger than the screen, a map made with [Tiled](https://www.mapeditor.org), an
animated hero who runs, jumps and stops against walls:

```humalis
page "plateforme" :
    variable heros = fiche avec x 64 et y 200 et largeur 24 et hauteur 32 et vx 0 et vy 0 et au_sol faux
    variable eclat = 0
    titre "Platformer"
    scene "niveau" de 640 par 384 avec description "The hero runs on platforms" et fond "#8fd3ff" :
        camera qui suit heros dans un monde de 1920 par 384
        tuiles "niveau1.tmj" a 0, 0
        animation "heros.png" a heros.x, heros.y de 24 par 32 avec cases 1 a 4 a 10 images par seconde
        si eclat est superieur a 0 :
            particules a heros.x, heros.y avec couleur "#ffd23f" et nombre 30 et duree 0,4 seconde
    a chaque image :
        changer heros.vx par 220 * axe horizontal de la manette
        pour chaque doigt sur "niveau" :
            si doigt.x est inferieur a heros.x :
                changer heros.vx par -220
            sinon :
                changer heros.vx par 220
        si heros.au_sol est vrai et la touche "espace" est enfoncee :
            changer heros.vy par -560
            faire vibrer la manette pendant 0,1 seconde
        changer heros.vy par heros.vy + 1400 * ecart
        deplacer heros sans traverser la couche "murs" de "niveau1.tmj"
```

- `camera qui suit heros dans un monde de 4000 par 600`: the scene shows part of the
  world, centred on the followed record, without leaving it; `avec zoom 2` magnifies
  twice. One camera per scene. Every shape, `point` and the fingers are in world
  coordinates.
- `tuiles "niveau1.tmj" a 0, 0`: a Tiled map saved as JSON (`.tmj`), orthogonal, of
  fixed size, its layers in CSV or uncompressed base 64. It is read at compile time: a
  missing file, an unknown layer or a compressed format is reported with its line. Its
  tilesets (embedded or in a `.tsj` next to it) and their images are copied with the
  other media. Visible layers are drawn in order, only the tiles on screen.
- `animation "heros.png" a x, y de 24 par 32 avec cases 1 a 4 a 10 images par seconde`:
  a strip of images side by side. Each cell has the proportions of the written size
  (here 24 by 32). The animation counts the scene's steps, 60 per second.
- `particules a x, y avec couleur "orange" et nombre 40 et duree 0,5 seconde`: a burst
  when the line appears, then one every « duree » while it stays; when it disappears,
  the particles live out their life. They touch nothing, and their randomness is the
  same on every device. Defaults: 20 white particles, 0.5 second.
- `deplacer heros sans traverser la couche "murs" de "niveau1.tmj"`: the record moves by
  `vx * ecart`, then by `vy * ecart`, and stops against the layer's full cells, never
  skipping one, even very fast. Against a wall, its speed on that axis becomes 0; if
  the record has an `au_sol` field, it says whether it has just landed. The record has
  `x`, `y`, `vx`, `vy`, and `largeur` and `hauteur` (or `rayon`).
- `rebondir balle sur raquette`: if they touch, the ball leaves by the least deep side,
  and its speed on that axis turns around.
- `pour chaque doigt sur "niveau" :`: each finger on the scene (a pressed mouse counts
  as one), with `doigt.x` and `doigt.y`.
- `faire vibrer la manette pendant 0,2 seconde` (`de la manette 2`): nothing without a
  gamepad, or with one that does not vibrate.
- The [platformer example](../exemples/jeux/plateforme/plateforme.humalis) brings it all
  together; `npm run essai:plateforme` plays it in Chromium.

### Games: 3d

A three-dimensional scene, drawn by the Humalis rendering engine (WebGL 2 on the web and the desktop, Metal on
iPhone, iPad and Mac): the same picture everywhere. Models come from tools such as Blender, in glTF format.

```humalis
page "garage" :
    materiau "beton" avec couleur "#9a9a96" et metal 0 et rugosite 0,9
    materiau "chrome" avec couleur "#d8d8e0" et metal 1 et rugosite 0,15
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable boule = fiche avec x 3 et y 1 et z -4 et rayon 1
    titre "Garage"
    scene 3d "garage" de 800 par 500 avec description "A red car in a garage" et fond "ciel" :
        camera qui suit voiture a 7 metres derriere avec champ de vision 60 degres
        plan a 0, 0, 0 de 40 par 40 avec materiau "beton"
        sphere a boule.x, boule.y, boule.z de rayon boule.rayon avec materiau "chrome"
        modele "voiture.glb" a voiture.x, voiture.y, voiture.z avec rotation 0, voiture.rotation, 0 degres et animation "rouler"
        lumiere du soleil venant de 1, -2, -1 avec intensite 3
        lumiere a 0, 3, -10 avec couleur "orange" et portee 12
        lumiere ambiante 0,25
    a chaque image :
        si la touche "gauche" est enfoncee :
            changer voiture.rotation par voiture.rotation + 120 * ecart
        tourner la camera de axe horizontal de la souris
        si l'utilisateur touche boule :
            jouer le son "choc.wav" depuis boule
```

- `scene 3d "name" de 800 par 500 avec description "…" :`: metres, y up, z towards you. `fond "ciel"` draws a
  gradient sky; a colour gives a plain background.
- The camera: `camera a 0, 2, 8 regardant 0, 0, 0`, or `camera qui suit voiture a 6 metres derriere` (behind
  the record, according to its `rotation` field in degrees, a third higher, smoothed); `avec champ de vision 60
  degres`, or `avec focale 35 millimetres` (10 to 300 mm on a 36 × 24 mm full-frame sensor, mutually exclusive with
  `champ de vision`) and `ouverture 2,8` (1 to 22, controlling background blur). One per scene; without one,
  `camera a 0, 2, 8 regardant 0, 0, 0`. When the followed record is a `personnage`, the camera aims at the upper body,
  according to its size, not at its feet.
- Shapes: `cube a x, y, z de 1 par 1 par 1`, `sphere a x, y, z de rayon 1`, `plan a x, y, z de 50 par 50` (on
  the ground), centred on their place, with `avec couleur …` or `avec materiau "…"`, `avec rotation 0, 90, 0
  degres` (around y, then x, then z) and `avec echelle 2`.
- Models: `modele "voiture.glb" a x, y, z` (glTF 2.0, a .glb, or a .gltf with its files), read at compile time
  with their materials, textures, skeletons (skinned on the GPU, up to 128 bones per skin) and animations; `avec
  animation "rouler"` loops an animation (any unknown literal name is reported at compile time). Animation options
  support smooth cross-fading when the animation changes (`avec animation allure en fondu de 0,25 seconde`),
  continuous blending of two animations (`avec melange de "marcher" et "courir" par facteur`, factor from 0 to 1),
  and one-shot playback with adjustable speed (`avec animation "saluer" sans boucle et vitesse 1,2`). Compressed
  models (Draco, meshopt) are refused with the step to follow in Blender. The
  [skeletons example](../exemples/jeux/squelette/squelette.humalis) demonstrates all three forms.
- Thousands of objects and levels of detail: `modeles "sapin.glb" selon foret avec portee 250 metres` (or
  `et modele lointain "sapin-loin.glb" apres 80 metres`) draws an entire list of records (`x`, `y`, `z`, and
  optionally `rotation` or `rx`, `ry`, `rz`, and `echelle`) using GPU instancing (one draw call per model and LOD
  level), automatically culling instances outside the camera frustum or beyond `portee` (300 metres by default).
  Static and dynamic instance buffers are separated so an unchanged list is never re-uploaded each frame. Skinned
  models are refused at compile time inside `modeles … selon`. The option
  `modele lointain "tour-loin.glb" apres 100 metres` also works on a single `modele`, with a ±5% hysteresis margin
  around the distance threshold to prevent flickering. The [forest example](../exemples/jeux/foret/foret.humalis)
  places over a thousand pine trees across a mountainous terrain with distant LOD models and sun shadows.
- World streaming (zones and chunks): to build a large world without keeping everything resident in memory, split a
  `scene 3d` into inline zones (`zone "village" autour de 200, 0, -150 de rayon 180 metres :` followed by its indented
  shapes) or external chunk files (`morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres`). A zone loads
  automatically when the camera (or followed record) enters its radius and unloads past 115% of that radius (a 15%
  hysteresis margin preventing rapid toggling), decoding models, terrains and chunks off the main thread and spreading
  GPU uploads across frames to preserve smooth 60 fps playback. On unload, GPU buffers, textures, instance batches and
  physics bodies exclusive to the zone are released cleanly with zero leaks; if a dynamic body enters a zone that is
  still loading, its physics step is paused until the zone's colliders are ready so it never falls through missing
  ground. A `.hscene` file uses the exact same grammar as the inside of a `scene 3d` (shapes, models, terrains, local
  lights and constant `variable` declarations for `modeles … selon`), is validated and compiled to a compact binary
  `HSCN` container at build time, and takes its file stem (without `.hscene`) as its zone name. In the page or in
  `a chaque image`, test whether a zone is ready with `si la zone "village" est chargee :` (or `n'est pas chargee`).
  The [world example](../exemples/jeux/monde/monde.humalis) travels across multiple zones including a `.hscene` chunk.
- Paths and navigation: `navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre` inside a `scene 3d`
  (settings: `avec pente maximale 45 degres et hauteur de marche 0,4 metre`, which are the defaults) builds at compile
  time the map of where this walker can go, from the terrain and the static shapes (those the physics sees as solid):
  it keeps a margin of the walker's radius along walls, leaves out slopes that are too steep and ceilings that are too
  low, and climbs steps that are low enough. `chemin depuis sentinelle vers voyageur` (two records with `x`, `y` and
  `z`) returns the list of steps `{ x, y, z }` of the shortest path: the start, each corner to go around, the end; the
  list is empty when there is no way through. Only shapes whose place is known at compile time enter the map (written
  numbers, calculations, `pour chaque` loops over a list that never changes); the others get a warning. Each `.hscene`
  chunk has its own map, which replaces the scene's around it while it is loaded. One navigation per page. The [paths
  example](../exemples/jeux/chemins/chemins.humalis) makes a walker go around walls and a steep hill.
- Materials: `materiau "name" avec couleur … et metal 0,9 et rugosite 0,2 et texture "paint.png"`, in the page;
  metal and roughness go from 0 to 1 (the glTF model). A material can also take a tangent-space normal map
  (`et relief "roche-relief.ktx2"`), a roughness map (`et rugosite "roche-rugosite.ktx2"`), texture tiling
  (`et repetition 12`), and `.ktx2` compressed textures (Basis Universal, also accepted inside `.glb` models via
  `KHR_texture_basisu`). The `--compresser-textures` flag on `humalis compile` converts material textures to `.ktx2`
  at compile time; generated games only embed the GPU transcoder (ASTC, BC7, ETC2 or RGBA8 fallback) when the scene
  actually uses `.ktx2`.
- What glows, shows through or is cut out: `et lueur 6` makes a material glow with its own colour (a sign, a screen,
  lava; from 0, no glow, to about twenty for a very bright neon), `et lueur 4 de couleur "#3cc8ff"` with another colour
  than its surface; the glow is added to the light and shadows do not darken it. `et transparence 0,85` (from 0,
  opaque, to 1, invisible) makes a window pane: transparent objects are drawn after the others, from the farthest to
  the nearest, and cast no shadow. `et decoupe` cuts out the transparent pixels of the material's image (foliage,
  fences), without sorting, shadows included; it needs a `texture`. A terrain does not take these three settings.
- Models made in Blender arrive with everything their `.glb` carries: glow (emission colour, image and strength),
  baked corner shadows (occlusion, often on a second UV set), cut-out (alpha "Clip") and transparency (alpha "Blend"),
  faces seen from both sides, and textures moved, rotated or tiled by a Mapping node. A model without any of these is
  drawn exactly as before, at the same cost. The [workshop example](../exemples/jeux/atelier/atelier.humalis) brings
  both together, with the Blender script that builds its model.
- Terrains: `terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe"` (or
  `et materiau de pente "roche"` to blend rocky slopes above 35°). The heightmap is an 8-bit or 16-bit grayscale PNG
  converted at compile time into `.hterr` (heights and precomputed normals), rendered as multi-LOD tiles with
  seam-free skirts and automatically registered as a solid Jolt `HeightFieldShape` in physics scenes. Exact ground
  altitude at any point is queried with bilinear interpolation via
  `hauteur du terrain "vallee.png" a voyageur.x, voyageur.z` (returning 0 outside the terrain). The
  [terrain example](../exemples/jeux/terrain/terrain.humalis) combines slope blending, physics and height queries.
- Lights: `lumiere du soleil venant de 1, -1, 0,5 avec intensite 3` (the direction the light travels),
  `lumiere a x, y, z avec couleur … et portee 10` (8 at most), `lumiere ambiante 0,2` (its strength, from 0 to 1:
  shadows stay black at 0 and fade near 1), `projecteur a x, y, z regardant
  x2, y2, z2 avec angle 40 degres et intensite 4 et couleur "#ffe6c4" et portee 18 metres et ombres` (aimed spotlight:
  `ASpotLight` in Unreal, `SpotLight3D` in Godot, PBR cone on web/desktop/Apple/Android/Windows), and `panneau lumineux
  a x, y, z de 3 par 1,5 regardant x2, y2, z2 avec intensite 3 et couleur "#ffffff" et portee 15 metres et ombres`
  (rectangular area softbox: `ARectLight` in Unreal, area light on Godot and the other targets, at most 8 studio lights
  per scene). With no light written, a default sun lights the scene.
- Sun shadows: add `et ombres` (or `et ombres sur 80 metres`, 60 metres by default) on `lumiere du soleil` to cast
  3-cascade shadows around the camera; without `ombres`, the sun keeps its zero-shadow cost. Add `sans ombre` to a
  shape or model (`cube a 0, 2, 0 de 1 par 1 par 1 avec couleur "#ffd23f" sans ombre`) so it neither casts nor
  receives shadows.
- Sky: inside a `scene 3d` (one per scene), `ciel avec heure 17,5 et nuages 0,4` (hour from 0 to 24, clouds from 0
  to 1, default 0) computes a physical sky, horizon and ambient tint from the time of day, and sets the sun if no
  `lumiere du soleil` is written; `ciel avec image "coucher-soleil.hdr"` converts a `.hdr`, `.png` or `.jpg`
  panorama at compile time into a prefiltered cubemap (`.hciel`) for both the background and reflections on
  metallic/smooth materials.
- Fog: inside a `scene 3d` (one per scene), `brouillard entre 40 et 220 metres` or `brouillard entre 30 et 180
  metres avec couleur "#c9d9e8"` fades distant objects between the two distances (in metres); without a colour, it
  matches the sky horizon.

```humalis
page "vallee" :
    materiau "pierre" avec couleur "#8c8d91" et metal 0 et rugosite 0,85
    materiau "cuivre" avec couleur "#d98a4e" et metal 1 et rugosite 0,2
    variable heure_du_jour = 17,5
    titre "Valley"
    scene 3d "vallee" de 800 par 500 avec description "A valley at sunset with shadows and fog" :
        camera a 0, 4, 12 regardant 0, 1, 0
        ciel avec heure heure_du_jour et nuages 0,4
        lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres
        brouillard entre 30 et 180 metres
        plan a 0, 0, 0 de 120 par 120 avec materiau "pierre"
        cube a -2, 1, 0 de 2 par 2 par 2 avec materiau "pierre"
        sphere a 2, 1, 0 de rayon 1 avec materiau "cuivre"
        cube a 0, 3, -2 de 0,6 par 0,6 par 0,6 avec couleur "#ffd23f" sans ombre
    a chaque image :
        changer heure_du_jour par heure_du_jour + 0,05 * ecart
```

```humalis
page "atelier" :
    materiau "enseigne" avec couleur "#ff3cac" et lueur 6
    materiau "neon" avec couleur "#0c0c0c" et lueur 5 de couleur "#3cc8ff"
    materiau "vitre" avec couleur "#d8ecff" et rugosite 0,05 et transparence 0,85
    materiau "feuille" avec texture "feuille.png" et decoupe
    titre "Atelier"
    scene 3d "atelier" de 800 par 500 avec description "A workshop at night, a lit sign behind a shop window" :
        camera a 0, 2, 7 regardant 0, 1, 0
        lumiere du soleil venant de -0,4, -1, -0,5 avec intensite 2 et ombres
        lumiere ambiante 0,25
        plan a 0, 0, 0 de 12 par 12 avec couleur "#8a7058"
        cube a 0, 2,5, -3 de 2 par 0,6 par 0,1 avec materiau "enseigne"
        cube a -2,6, 2, -3 de 0,08 par 1,4 par 0,08 avec materiau "neon" sans ombre
        plan a 0, 1, 1,5 de 3 par 2 avec materiau "vitre" et rotation 90, 0, 0 degres
        plan a 2,4, 1,6, -2,9 de 1,4 par 1,4 avec materiau "feuille" et rotation 90, 0, 0 degres
```
- Collisions: `si voiture touche mur :` compares two 3d records (x, y, z, and centred largeur, hauteur and
  profondeur, or rayon). `si l'utilisateur touche voiture :`: a finger (or the mouse) on the record.
- The mouse: `axe horizontal de la souris` and `axe vertical de la souris` give the movement since the previous
  step (roughly in degrees); a click in the scene captures the mouse, Escape releases it; on a touch screen, a
  sliding finger acts as the mouse. `tourner la camera de …` turns the camera, in degrees.
- `jouer le son "moteur.wav" depuis voiture`: balance and volume follow the record's place relative to the
  camera, computed by Humalis (the same everywhere).
- A hand-written drawing: `utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur apple
  "./natif/Fanion.swift"` (at the top of the file), then `Fanion a 0, 4, -13 avec vent 1` in the scene. The web file
  exports a function `Fanion({ gl, vueProjection, camera, modele, temps, reglages })` (WebGL 2); the Apple one, a class
  `Fanion: Dessin3dHumalis` drawing with the scene's Metal encoder; the Android one, a class `Fanion :
  Dessin3dHumalis` drawing with OpenGL ES 3.0, on the drawing thread; the Windows one, a class `Fanion :
  Dessin3dHumalis` drawing with the scene's Direct3D 11 context; for Godot, `sur godot "./natif/fanion.gd"` (a script
  or a scene, see « Games in Godot »). Settings are numbers (« vent des collines »
  becomes `ventCollines`). They are drawn after the shapes, in the same pass.
- Produced for the web and the desktop (WebGL 2), for iPhone, iPad and Mac (Metal), for Android (OpenGL ES
  3.0) and for Windows (Direct3D 11, through the Vortice packages, added only when a page has a 3d scene; without a
  graphics card, Windows draws with WARP). The [garage example](../exemples/jeux/garage/garage.humalis) brings it all
  together; `npm run essai:garage` plays it in Chromium.

### Games: realistic rendering

One line per 3d scene gives a cinema-like image: `rendu realiste`. It turns on, all at once, high dynamic range and
filmic colour rendering (AgX, the one Blender uses: whites no longer burn out, shadows keep their detail), automatic
exposure (the eye getting used to the light when leaving a tunnel; a scene with ordinary lighting keeps its
exposure), a glow around strong lights and glowing materials, contact shadows (corners and objects resting on the
floor darken) and smoothing of jagged edges. It all adapts to the device: on a phone, glow and contact shadows work
at half resolution, and when the image can no longer hold 60 frames per second, the rendering resolution drops a
little (down to 70 %) before the image stutters.

- Settings, on the same line: `rendu realiste avec exposition 1,2 et halo 0,6` (a fixed exposure turns automatic
  exposure off; the glow goes from 0 to 1, 0.4 by default); `rendu realiste sans halo et sans ombre de contact`
  removes an effect.
- Focus, the blurred background of photos: `mise au point sur voiture avec flou 0,4` follows the record every frame;
  `mise au point a 12 metres` sets the distance (`avec flou` from 0 to 1, 0.5 by default).
- Colour grading, the colour mood of a film: `etalonnage "soir-dore.cube"` or `etalonnage "soir-dore.cube" a 60 %`.
  The `.cube` table (exported by Blender, DaVinci Resolve and photo software) is converted at compile time into a
  small 3D texture.
- `mise au point` and `etalonnage` need `rendu realiste` in the same scene. Without `rendu realiste`, a scene keeps
  exactly its rendering and its cost: an application where no scene uses it produces the same code as before.
- `montrer les mesures de la scene` adds to the banner the cost of each effect, measured by the graphics card, and
  the rendering resolution: “Réaliste 90 % · scène 4,1 · contact 0,6 · lissage 0,4 · … ms”.
- A hand-written drawing receives the high dynamic range image: it writes a linear colour (`lineaire: true` in its
  context on the web; `formatCouleur` is `.rgba16Float` on Apple; `lineaire` on Android, `Lineaire` on Windows).
- On the web, a realistic scene needs a graphics card that can draw in high dynamic range (`EXT_color_buffer_float`);
  on Android, `EXT_color_buffer_half_float`. Without it, the scene keeps its former rendering and the log says so
  once. The [cinema example](../exemples/jeux/cinema/cinema.humalis) shows the same scene without and with it.

```humalis
page "vallee" :
    variable voiture = fiche avec x 0 et y 0,5 et z 0 et largeur 2 et hauteur 1 et profondeur 4
    materiau "phare" avec couleur "#fff4d6" et lueur 8
    titre "Vallée"
    scene 3d "vallee" de 960 par 540 avec description "A car at sunset, headlights on" :
        rendu realiste avec halo 0,6
        mise au point sur voiture avec flou 0,4
        etalonnage "soir-dore.cube" a 60 %
        ciel avec heure 18,5 et nuages 0,3
        camera a 0, 2, 9 regardant 0, 1, 0
        plan a 0, 0, 0 de 200 par 200 avec couleur "#6b6f55"
        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur "#b0141c"
        sphere a -0,7, 0,6, 2,05 de rayon 0,12 avec materiau "phare"
        sphere a 0,7, 0,6, 2,05 de rayon 0,12 avec materiau "phare"
```

### Games: bouncing light, water and sun rays

- `lumiere indirecte`, one line per 3d scene: the light that bounces is computed at compile time, in a grid of
  measuring points (probes). The underside of a roof darkens where the sky does not see it, a red wall tints the ground
  next to it, the sunlit ground sends light back under a gallery. At display time it costs almost nothing (four texture
  reads per pixel): it works on a phone. Still shapes make it; moving shapes receive it (a warning names the shapes
  left out). It replaces the automatic ambient light; a written `lumiere ambiante` is still added on top.
- `lumiere indirecte qui suit le soleil`: the light follows the hour of the sky (`ciel avec heure …`) when the hour
  changes during play. An hour that changes without « qui suit le soleil » is followed too: the light is computed at
  several hours and blended at display time. With « qui suit le soleil », the graphics card recomputes the bounces
  during play, one slice of probes per frame (WebGPU on the web, Metal on Apple, OpenGL ES 3.1 on Android, Direct3D 11
  at level 11_0 on Windows); an older card blends the hours computed at compile time.
- `reflets a 0, 2, -2 dans 12 par 4,2 par 4 metres`: a reflection place. Inside this box, smooth materials (`metal`,
  low `rugosite`) reflect what surrounds them (the gallery, the pillars) instead of the sky. The place is photographed
  at the start, when models arrive and when the hour of the sky changes by a quarter of an hour. With
  `rendu realiste`, on a computer, screen-space reflections are added: what the camera already sees (a bench, a
  pillar) is reflected exactly in the floor, and the place fills in what leaves the image.
- `eau a 0, 0, -200 de 400 par 400 avec vagues 0,3`, a shape like `plan`: animated waves (from 0, a mirror, to 1, a
  rough sea), the reflection of the sky, the bottom visible near the edge and fading into the colour of the water
  further out (`avec couleur "#2f6f73" et vagues 0,1`), foam where the water touches a shape. Water is not solid.
- `brouillard entre 20 et 160 metres avec rayons du soleil`: the rays that pass between shadows (trees, a window) in
  the fog. They need the sun's shadows (`… et ombres`).
- Without these lines, a scene keeps exactly its rendering and its cost. With water or rays and without
  `rendu realiste`, the scene is drawn off screen and then copied (the water sees its bottom, the rays the depth).
  The [patio example](../exemples/jeux/patio/patio.humalis) shows the same scene without and with bouncing light.

```humalis
page "patio" :
    titre "Patio"
    scene 3d "patio" de 960 par 540 avec description "Un patio au soleil du soir, un bassin et une galerie" :
        lumiere indirecte
        ciel avec heure 17,5 et nuages 0,2
        lumiere du soleil venant de 0,7, -0,55, 0,45 avec intensite 3 et ombres sur 30 metres
        brouillard entre 12 et 120 metres avec rayons du soleil
        camera a 7, 3,2, 9 regardant 0, 1,2, -1
        plan a 0, 0, 0 de 24 par 24 avec couleur "#d9cbb3"
        cube a -6, 2, 0 de 0,4 par 4 par 8 avec couleur "#c0392b"
        cube a 0, 4,1, -2 de 12 par 0,2 par 4 avec couleur "#f2efe8"
        reflets a 0, 2, -2 dans 12 par 4,2 par 4 metres
        eau a 3,5, 0,3, 4,5 de 5 par 2,8 avec couleur "#2f6f73" et vagues 0,08
```

- With `montrer les mesures de la scene`, an “Effets” line gives the cost of these effects, measured by the graphics
  card: “Effets · eau 0,1 · rayons 0,2 · indirecte 0,4 ms · capture 0,6 ms”. Capturing a reflection place is listed
  apart, since it does not come back every frame. With `rendu realiste`, the “Réaliste” line also gives the
  screen-space reflections.

### Games: fine materials and wind

- Four `materiau` settings give the materials seen in shop windows:
  - `et vernis 1`: a second glossy layer (a car body, lacquered furniture), from 0 to 1; it reflects the sky,
    reflection places and bouncing light, and slightly mutes the colour underneath;
  - `et transparence 1 et refraction 1,5`: glass or water bends what is seen behind; the index goes from 1 to 3
    (water 1.33, glass 1.5, diamond 2.4) and needs transparency;
  - `et velours 0,8`: the soft glow at the edges of fabrics, from 0 to 1, tinted by the material's colour;
  - `et translucidite 0,5`: light passing through a leaf, skin or wax, from 0 to 1.
- A model exported from Blender brings them too: the “Coat” layer (varnish), “Transmission” and the index (glass),
  “Sheen” (velvet), diffuse transmission (translucency); the volume thickness tints what passes through.
- `vent venant de 1, 0, 0,3 avec force 0,4`, one line per 3d scene: the wind bends models `avec feuillage`
  (`modeles "sapin.glb" selon arbres avec feuillage`, `modele "buisson.glb" a 2, 0, 1 avec feuillage`) and orients
  the waves of the water. The direction is brought down to the ground; the force goes from 0 (calm) to 2 (storm). The
  foot of a model does not move, its top moves most; vertex colours painted in Blender (red) set what bends. Shadows
  bend with it.
- Translucency is approximated: light wraps around the shape and comes back out towards the camera, dimmed by the
  thickness; there is no true scattering under the surface (the softness of skin). Varnish keeps a fine roughness
  (0.03); a Blender model's comes from its “Coat” layer. Refraction reads the scene already drawn, shifted on the
  screen: a glass does not see another glass behind it (it sees it simply blended), what leaves the image is replaced
  by its edge, and a top view keeps the plain blending of transparency.
- Without these settings, a material keeps its rendering and its cost; an application that uses none of them
  produces the same code as before.

```humalis
page "vitrine" :
    variable arbres = [fiche avec x -6 et y 0 et z -4, fiche avec x 6 et y 0 et z -5]
    materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1
    materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 1 et refraction 1,5
    materiau "fauteuil" avec couleur "#3b1f5c" et velours 0,8
    materiau "feuille" avec couleur "#5f8f3a" et translucidite 0,5
    titre "Vitrine"
    scene 3d "vitrine" de 960 par 540 avec description "Une voiture vernie, un verre, un fauteuil de velours et des sapins au vent" :
        camera a 0, 2,5, 9 regardant 0, 1, 0
        lumiere du soleil venant de 0,6, -1, 0,4 avec intensite 3 et ombres sur 40 metres
        vent venant de 1, 0, 0,3 avec force 0,4
        plan a 0, 0, 0 de 30 par 30 avec couleur "#d9cbb3"
        cube a -2, 0,6, 0 de 3 par 1,2 par 1,6 avec materiau "carrosserie"
        sphere a 1,5, 0,8, 1 de rayon 0,8 avec materiau "verre"
        cube a 3,5, 0,5, -1 de 1,2 par 1 par 1,2 avec materiau "fauteuil"
        modeles "sapin.glb" selon arbres avec feuillage
```

### Games: cinematic sequences

In a page that contains a `scene 3d`, one or more `sequence` blocks describe a timeline split into chronological
shots: camera moves, focal length changes, sky time, focus, object motion and fades to black. A deterministic player
(60 Hz virtual time) previews the sequence in real time on every target (web, desktop, Apple, Android, Windows and
Godot) with the same camera positions and focal lengths everywhere.

- Cinema camera (on `camera` in the scene or inside a shot): `avec focale 35 millimetres` (10 to 300 mm, converted
  into exact vertical field of view `2 · atan(12 / f)`; mutually exclusive with `champ de vision`) and `ouverture 2,8`
  (1 to 22).
- Declaring a sequence in the page: `sequence "visite" de 1920 par 1080 a 24 images par seconde :` (resolution up to
  7680 × 4320, frame rate between 1 and 120 fps), optionally followed by `qualite apercu` / `qualite film` /
  `qualite cinema`, `musique "theme.wav" avec volume 0,7 et fondu de 1 seconde`, and a series of
  `plan "nom" de D a F secondes :` blocks. Overlapping shots are rejected at compile time, as is any fade longer than
  its shot.
- Inside a shot:
  - camera: `deplacer camera de x1, y1, z1 vers x2, y2, z2 regardant …` (a point `x, y, z` or a record),
    `deplacer camera sur chemin parcours regardant …` (a list of at least two points interpolated with a Catmull-Rom
    spline), or `tourner camera autour de cible a R metres et hauteur H metres de A1 a A2 degres`; easing
    `avec courbe douce` (default) or `avec courbe lineaire`;
  - optics and mood: `regler focale a 85 millimetres` (with optional `et ouverture a 2,8`),
    `animer focale de 35 vers 85 millimetres`, `animer heure du ciel de 16,5 vers 18,5`,
    `animer exposition de 0,8 vers 1,4`, `mise au point sur cible` or `animer mise au point de 4 vers 12 metres`;
  - objects and transitions: `deplacer cible de … vers …`, `tourner cible de … vers … degres`,
    `jouer animation "phares" sur cible a 5,5 secondes` (checked against the `.glb` when anchored on `cible`),
    `fondu depuis noir pendant 0,8 seconde` and `fondu vers noir pendant 1 seconde`.
- Without a `jouer la sequence` event, the first sequence starts automatically on page load to preview framing and
  pacing; with `jouer la sequence "visite"` in an event (button click, page load, etc.), it starts on demand.

```humalis
page "visite" :
    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 0
    variable parcours = [fiche avec x 5 et y 2 et z 10, fiche avec x 10 et y 3 et z 12, fiche avec x 16 et y 4 et z 16]
    titre "Tour"
    bouton "Replay"
    scene 3d "cour" de 960 par 540 avec description "A courtyard and vehicle filmed in a sequence" :
        rendu realiste
        ciel avec heure 16
        camera a 0, 2, 14 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8
        plan a 0, 0, 0 de 40 par 40 avec couleur "#d9cbb3"
        cube a voiture.x, voiture.y, voiture.z de 2 par 1,2 par 4 avec couleur "#c0392b"
    sequence "visite" de 1920 par 1080 a 24 images par seconde :
        qualite cinema
        plan "approche" de 0 a 5 secondes :
            deplacer camera de 0, 2, 14 vers 6, 3, 10 regardant voiture avec courbe douce
            animer focale de 35 vers 50 millimetres
            animer heure du ciel de 16 vers 18
            mise au point sur voiture
            fondu depuis noir pendant 0,5 seconde
        plan "travelling" de 5 a 9 secondes :
            deplacer camera sur chemin parcours regardant voiture avec courbe douce
            deplacer voiture de 0, 0, 6 vers 4, 0, 6 avec courbe lineaire
        plan "orbite" de 9 a 12 secondes :
            tourner camera autour de voiture a 8 metres et hauteur 2,5 metres de -30 a 90 degres avec courbe douce
            regler focale a 85 millimetres et ouverture a 2,8
            tourner voiture de 0, 0, 0 vers 0, 45, 0 degres avec courbe douce
            fondu vers noir pendant 0,5 seconde
    quand l'utilisateur clique sur "Replay" :
        jouer la sequence "visite"
```

### Games: physics

In a 3d scene, bodies that fall, collide, roll and bounce, a car on its wheels, a character who walks and climbs
stairs. The physics is Jolt's, the same on every device.

```humalis
page "garage" :
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable mur = fiche avec x 0 et y 1,5 et z -14 et largeur 20 et hauteur 3 et profondeur 1
    variable caisses = [fiche avec x 0 et y 2 et z 9, fiche avec x 0,1 et y 4 et z 9]
    variable heurts = 0
    titre "Garage"
    scene 3d "garage" de 800 par 500 avec description "A car and crates" et fond "ciel" et gravite 9,81 :
        camera qui suit voiture a 7 metres derriere sans traverser les murs
        plan a 0, 0, 0 de 60 par 60 avec couleur gris
        cube a mur.x, mur.y, mur.z de mur.largeur par mur.hauteur par mur.profondeur avec couleur "#b5533c"
        vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35
        pour chaque caisse dans caisses :
            cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 15 et rebond 0,2 et frottement 0,8
    a chaque image :
        variable gaz = 0
        si la touche "haut" est enfoncee :
            changer gaz par 1
        conduire voiture avec acceleration gaz et direction axe horizontal de la manette
        si voiture touche mur :
            changer heurts par heurts + 1
```

- `avec masse 10` (in kilograms) makes a cube, a sphere or a model a moving body: its place is written
  `caisse.x, caisse.y, caisse.z`, and Humalis writes it back into the record on every frame (with `vitesse_x`,
  `vitesse_y`, `vitesse_z` and `rotation`, the heading in degrees, when the record has them). For repeated bodies,
  `pour chaque caisse dans caisses :` rewrites the list. A body is drawn turned the way it rolls.
- Without a mass, the scene's cubes, spheres, planes and models are still and solid; a model with a mass takes its
  hull, without one its triangles. A shape drawn at a body's place (`heros.y + 0,9`) follows it without hitting it.
- `et rebond 0,3` (0 by default, 1 without loss) and `et frottement 0,8` (0.5 by default). The scene: `et gravite
  1,62`, in m/s² (9.81 by default; 0 for space).
- `pousser caisse de 0, 6, 0` adds this velocity at once, in m/s; `appliquer une force de 0, 0, -20 a caisse` pushes
  during the frame, in newtons.
- `vitesse de caisse`: its speed, in m/s. `si caisse touche mur :` becomes a real contact when both records are
  bodies.
- `ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres`: a record `touche`, `distance`, `x`, `y`, `z`;
  the body the ray starts from is ignored.
- `vehicule a … avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35`: the chassis is the record's box
  (largeur, hauteur, profondeur, wheels included), the model is drawn in its place. `conduire voiture avec
  acceleration A et direction D et frein F` holds for the frame (each from -1 to 1; direction -1 turns left); going
  back first brakes.
- `personnage a heros.x, heros.y, heros.z de 1,8 metres`: its place is its feet. `deplacer heros de dx, 0, dz` is
  its step for this frame: it slides along walls, climbs steps and gentle slopes; `heros.au_sol` tells whether it
  stands, and `pousser heros de 0, 5, 0` makes it jump. It is not drawn: a model or a cube placed at `heros.x,
  heros.y, heros.z` shows it.
- `camera qui suit voiture a 7 metres derriere sans traverser les murs`: the eye stops in front of what is still and
  solid; too close, it rises above the followed record and looks down.
- Humalis writes at the top of `a chaque image` the physics step (1/60 of a second), then the reading back of the
  bodies; it adds `a chaque image` when it is missing.
- Produced for the web and the desktop (Jolt through the jolt-physics package, in WebAssembly, loaded only when a
  page has physics), for iPhone, iPad and Mac and for Android (the Jolt 5.7.0 sources, downloaded once at compile
  time, checked and kept in Humalis's cache, then compiled into the project) and for Windows (the JoltPhysicsSharp
  package). The [garage example](../exemples/jeux/garage/garage.humalis) and the
  [staircase](../exemples/jeux/escalier/escalier.humalis) bring it all together.

### Games: 3d sound

In a 3d scene, sounds have a place. You hear them from the camera: louder up close, to the left or to the right,
higher-pitched as they approach, muffled behind a wall.

```humalis
page "clairiere" :
    variable promeneur = fiche avec x 0 et y 0 et z 6
    variable voiture = fiche avec x 60 et y 0,7 et z -30 et largeur 2 et hauteur 1,4 et profondeur 4
    variable cloche = fiche avec x -6 et y 2,5 et z -2 et rayon 0,5
    titre "Clairière"
    scene 3d "clairiere" de 800 par 500 avec description "Une rivière derrière un mur, une voiture qui passe, une cloche" et fond "ciel" et gravite 9,81 :
        camera a promeneur.x, 1,7, promeneur.z regardant promeneur.x, 1,7, promeneur.z - 1
        acoustique "foret" avec murs qui etouffent le son
        plan a 0, 0, 0 de 200 par 200 avec couleur "#5d8a45"
        cube a 6, 1,5, -7 de 6 par 3 par 0,6 avec couleur "#8c8d91"
        son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7
        cube a voiture.x, voiture.y, voiture.z de 2 par 1,4 par 4 avec couleur "#c0392b"
        son "moteur.wav" sur voiture en boucle avec portee 60 metres
        sphere a cloche.x, cloche.y, cloche.z de rayon cloche.rayon avec couleur "#c9a227"
    a chaque image :
        changer voiture.x par voiture.x - 18 * ecart
        si la touche "espace" est enfoncee :
            jouer le son "cloche.wav" depuis cloche
```

- `son "riviere.wav" a 12, 0, -20 en boucle`: a placed source that plays as long as the line is there; inside a
  `si`, it fades out over 50 milliseconds when the condition becomes false. `son "moteur.wav" sur voiture en boucle`
  follows the record (its `x`, `y` and `z`).
- `avec portee 40 metres`: beyond that distance it can no longer be heard (50 metres by default); the sound falls
  off smoothly with distance. `et volume 0,7`: from 0 (silent) to 1 (full). The file is a `.wav` or an `.mp3`.
- A fast-moving source changes pitch (the Doppler effect), computed by Humalis from the speeds of the source and of
  the camera, and bounded so it stays natural.
- `acoustique "grotte"`: the echo of the place, one per scene (`exterieur`, `foret`, `salle`, `couloir`, `grotte`,
  `cathedrale`); `avec reverberation 0,7` sets its strength, from 0 to 1. Changing the acoustics glides over one
  second.
- `avec murs qui etouffent le son`: a solid wall between the camera and a source makes the sound duller and quieter.
  The walls come from physics: the scene needs gravity.
- `jouer le son "cloche.wav" depuis cloche`: a short sound, placed at the record (which has `x`, `y`, `z` and
  `rayon`), played once.
- On the web, nothing plays before the person's first gesture. When the app goes to the background, the sound stops
  and resumes when it comes back.
- Produced for the web and the desktop (Web Audio: HRTF `PannerNode`, convolution reverb), and for iPhone, iPad,
  Mac, Android and Windows (miniaudio 0.11.25, MIT-0 licence: its sources are downloaded once at compile time,
  checked against their fingerprint and kept in Humalis's cache; on Windows, the Hexa.NET.MiniAudio package). The
  [clearing example](../exemples/jeux/son/son.humalis) brings it all together.

---

### Games: scenery prepared in the scene editor

A village, a forest or an arena is laid out with the mouse; the program then places it and reads its markers:

```humalis
page "village" :
    variable depart = repere "depart" dans "village.hscene"
    variable voyageur = fiche avec x depart.x et y 0 et z depart.z
    titre "Le village"
    scene 3d "village" de 960 par 540 avec description "Un village et un bois, un voyageur à l'entrée" :
        camera a voyageur.x + 14, 11, voyageur.z + 18 regardant voyageur.x, 1, voyageur.z
        decor "village.hscene"
        decor "bois.hscene" a 60, 0, -30
        cube a voyageur.x, 0,7, voyageur.z de 0,6 par 1,4 par 0,4 avec couleur "#2f6db5"
```

- `decor "village.hscene"` places the whole file in the 3d scene, always loaded (no zone: to load a file only when
  the camera comes near, use `morceau "…" autour de …`). `decor "bois.hscene" a 60, 0, -30` places it elsewhere
  (written numbers); the same file can be placed several times. It is checked and converted at compile time, with its
  models, and shipped on the web, the desktop, iPhone, iPad, Mac, Android and Windows.
- A `.hscene` file is a text with the same lines as the inside of a `scene 3d` (shapes, models, `modeles … selon` with
  the list written in the file, terrains, lights), with `#` comments. It adds its markers, named invisible points:
  `repere "depart" a 0, 0, 22 avec rotation 180 degres` (the rotation, a single angle around the vertical axis, is
  optional). A marker is only placed in a `.hscene`.
- `repere "depart" dans "village.hscene"` gives the marker's `x`, `y`, `z`, `rotation` record, read at compile time:
  its place in the world, including the `decor` offset (60, 0, -30 for a marker at the origin of the wood). A file
  placed at two places does not give its markers: there would be no telling which one. An unknown marker is refused,
  with the names that exist.
- `humalis editer village.humalis` opens the scene editor in the browser, on the local machine. It shows each
  `.hscene` the game places with the real 3d engine, in the game's light, sky and materials, on its ground: place
  models from the folder, cubes, spheres, planes, lights and markers, move them on the ground, raise them, turn them,
  scale them, duplicate or delete them (with the mouse or in the fields), undo. Ctrl+S saves: only the numbers that
  changed are rewritten in the text, comments and line order stay, and the game served next to it (as by
  `humalis lancer`) reloads. Scenery the game places but that does not exist yet is created. A place written with a
  calculation stays locked (it is changed by hand). No account, nothing online: the page only answers `localhost`, and
  only the game's `.hscene` files are written.
- The editor assembles a scene; models, textures and height maps are made in Blender, Krita and other tools. The
  [village example](../exemples/jeux/village/village.humalis) places two pieces of scenery and walks a traveller from
  marker to marker.

---

### Games: the interface over the scene

A score, a health bar, a pause button or a minimap stay fixed on screen while the scene moves: write them in a
`par-dessus la scene :` block, inside the scene (2d or 3d), once.

```humalis
page "course" :
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable tour = 1
    variable vie = 80
    variable en_pause = faux

    titre "Course"
    scene 3d "course" de 960 par 540 avec description "A car on a track" :
        camera qui suit voiture a 7 metres derriere
        plan a 0, 0, 0 de 200 par 200 avec couleur "#4f7a3a"
        cube a voiture.x, 0,5, voiture.z de 2 par 1 par 4 avec couleur rouge
        par-dessus la scene :
            texte "Lap {tour} of 3" en haut a gauche avec taille grande
            progression vie avec maximum 100 et description "Health" en haut a droite
            bouton "Pause" en bas a droite
            vue de dessus de 160 par 160 en bas a gauche qui suit voiture
            si en_pause est vrai :
                texte "Paused" au centre avec taille tres_grande

    quand l'utilisateur clique sur "Pause" :
        changer en_pause par vrai
```

- The block holds **ordinary page elements** (`texte`, `titre`, `sous-titre`, `bouton`, `image`, `icone`,
  `progression`, `badge`, `compteur`, `etoiles`, `chargement`, `avatar`) with their usual options and events, and
  `si` blocks. They do not move with the camera and stay real elements: read by VoiceOver, TalkBack and screen
  readers, reachable with the keyboard.
- Each element says where it goes, at the end of the line or right after its text: `en haut a gauche` (top left),
  `en haut` (top), `en haut a droite` (top right), `a gauche` (left), `au centre` (centre), `a droite` (right),
  `en bas a gauche` (bottom left), `en bas` (bottom), `en bas a droite` (bottom right). Two elements in the same place
  stack from the edge towards the centre (at the bottom, the first one written is at the edge). A margin keeps them
  off the edge, and the screen's safe area (notch, rounded corners) is respected. Places are only written in this
  block.
- `vue de dessus de 160 par 160 en bas a gauche` adds a minimap: a second camera looking down, drawn in a box whose
  size is in scene units (it grows with the scene). In a 3d scene, `qui suit voiture` centres it on a record and
  `avec hauteur 120 metres` sets how much it shows (without it, enough to see every placed shape); north is up. In a
  2d scene it shows the whole scene (or the world of the following camera), with a white frame around what the camera
  sees.
- The minimap is one extra, lighter pass per frame: no shadows, no sky or fog, and the coarsest terrain level of
  detail.
- Produced for the web and desktop (HTML elements over the canvas), Apple (`.overlay` over the Metal view), Android
  (`Box` over the `GLSurfaceView`) and Windows (a WPF grid over the scene). The [race
  example](../exemples/jeux/interface/interface.humalis) brings together score, health bar, pause button, lane buttons
  and a minimap that follows the car.

### Games: scene metrics and profiler

To watch a scene's frame rate (2d or 3d) and adapt quality settings on the fly, write
`montrer les mesures de la scene` inside the scene and read `mesures de la scene` inside `a chaque image` (or an event).

```humalis
page "course" :
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1 et profondeur 4
    variable qualite = 3
    titre "Race"
    scene 3d "course" de 960 par 540 avec description "A car on a track" :
        montrer les mesures de la scene
        camera qui suit voiture a 7 metres derriere
        plan a 0, 0, 0 de 200 par 200 avec couleur "#4f7a3a"
        cube a voiture.x, 0,5, voiture.z de 2 par 1 par 4 avec couleur rouge
    a chaque image :
        variable perf = mesures de la scene
        si perf.images_par_seconde est inferieur a 30 et qualite est superieur a 1 :
            changer qualite par qualite - 1
```

- `montrer les mesures de la scene` displays a discreet, accessible overlay (readable by screen readers, never blocking
  pointer input): frames per second, frame duration (ms), Humalis logic time, physics time, draw time, draw calls,
  triangles, texture memory and active bodies. It sits in the top-right corner by default, or picks the first free slot
  if `par-dessus la scene` already occupies top-right.
- `mesures de la scene` (or `mesures de la scene "name"` when the page has multiple scenes) returns an 8-field record
  updated once per frame as a half-second (500 ms) rolling average: `images_par_seconde`, `duree_ms`, `logique_ms`,
  `physique_ms`, `dessin_ms`, `appels`, `triangles`, `textures_mo`.
- The `--mesurer` flag on `humalis compile` and `humalis lancer` enables the overlay on every scene without editing the
  file. Without the phrase or `--mesurer`, no counter is compiled: zero overhead.
- Every field keeps the same meaning across all four platforms (any unavailable field in 2d or on a platform reads `0`):
  - **Web & desktop** (Canvas 2D / WebGL 2 + Jolt WASM): all metrics measured (`triangles` and `physique_ms` are `0` in 2d).
  - **Apple** (SwiftUI / Metal + Jolt): timings, draw calls, triangles, real Metal texture memory (`allocatedSize`);
    `triangles`, `textures_mo` and `physique_ms` are `0` in 2d; active bodies counted from synchronised dynamic bodies.
  - **Android** (Compose / OpenGL ES 3.0 + Jolt): timings, draw calls, triangles, estimated GLES 3.0 texture memory;
    `triangles`, `textures_mo` and `physique_ms` are `0` in 2d; active bodies counted from synchronised dynamic bodies.
  - **Windows** (WPF / Direct3D 11 + JoltSharp): timings, draw calls, triangles, estimated Direct3D 11 texture memory,
    active Jolt bodies (`IsActive`); `triangles`, `textures_mo` and `physique_ms` are `0` in 2d.
- `humalis profiler jeu.humalis --cible web --duree 15` runs the game in headless Chromium for the requested duration,
  records every frame and prints a report in French: frames slower than 16.6 ms, hottest Humalis lines (mapped back via
  source maps), heaviest models by triangle count, and largest textures. See the
  [metrics example](../exemples/jeux/mesures.humalis).

### Games: local saves and achievements

Save a whole record to a named slot. Its fields can contain numbers, text, booleans, lists, and nested records. The game stores the UTC time of the save and its format version. The version defaults to 1. Choose a new number when you change the format, and read it before resuming an old save.

```humalis
programme :
    variable etat = fiche avec score 12 et objets ["carte", "boussole"]
    sauvegarder etat dans la partie "départ" avec version 2

    si la partie "départ" existe :
        afficher version de la partie "départ"
    essayer :
        charger la partie "départ" dans etat
    si erreur :
        afficher raison

    pour chaque emplacement dans parties sauvegardees :
        afficher "{emplacement.nom} : {emplacement.date}, version {emplacement.version}"
    supprimer la partie "départ"

    succes "balise" titre "Balise" avec description "Trouver le passage"
    debloquer le succes "balise"
    si le succes "balise" est debloque :
        pour chaque obtenu dans succes debloques :
            afficher obtenu.titre
```

If a save is missing or its checksum is wrong, `charger` leaves the variable intact. Use `essayer` to show the error or continue. The existence test and the list include only readable saves. Each unlocked achievement has a `nom` (name), `titre` (title), and `description`. Achievements remain unlocked when the game closes.

Use these phrases in a program, page, or scene. On a page or in a scene, put a save action in the event that should trigger it, such as a click on a Save button. A save action written directly in the view runs when the page opens. Data stays on the device and requires no account. Web and desktop use `localStorage`. On Apple, Android, and Windows, the `sauvegardes` directory is in Application Support, the app’s files directory, and LocalApplicationData, respectively. Node and native C programs use a `sauvegardes` directory beside the program.

### Games: multiplayer

Two to sixteen players meet in a **salon** (a room), served by your own Humalis server. Each one shares their state
(position, anything else) and sees the others move smoothly; events (a finished lap, a wave) reach everyone, in order.

```humalis
serveur "course" :
    salon "circuit" jusqu'a 4 joueurs a 20 envois par seconde
    quand un joueur rejoint "circuit" :
        envoyer evenement "arrivee" avec fiche avec nom joueur.nom au salon
    quand un evenement "tour" arrive dans "circuit" :
        si evenement.temps est inferieur a 20 :
            refuser "temps impossible"
        envoyer evenement "tour-valide" avec fiche avec nom joueur.nom et temps evenement.temps au salon

page "course" :
    variable moi = fiche avec x 400 et y 300 et rotation 0
    variable code_salon = ""
    variable nouvelles = ""
    titre "Course"
    scene "piste" de 800 par 600 avec description "La piste et les autres pilotes" :
        pour chaque j dans joueurs du salon :
            cercle a j.x, j.y de rayon 20 avec couleur bleu
            texte "{j.nom}" a j.x - 30, j.y - 44
        cercle a moi.x, moi.y de rayon 20 avec couleur rouge
    a chaque image :
        changer moi.x par moi.x + 200 * axe horizontal de la manette * ecart
        si le salon est connecte :
            partager moi avec le salon
    texte "{nouvelles}"
    texte "Code : {code_salon}"
    bouton "Créer"
    bouton "Rejoindre"
    bouton "Tour"
    quand l'utilisateur clique sur "Créer" :
        creer un salon "circuit" dans code_salon
    quand l'utilisateur clique sur "Rejoindre" :
        essayer :
            rejoindre le salon "circuit" avec code code_salon
        si erreur :
            changer nouvelles par raison
    quand l'utilisateur clique sur "Tour" :
        envoyer evenement "tour" avec fiche avec temps 42 au salon
    quand un evenement "arrivee" arrive :
        changer nouvelles par "{evenement.nom} arrive"
    quand un evenement "tour-valide" arrive :
        changer nouvelles par "{evenement.nom} : {evenement.temps} s"
```

On the server:

- `salon "circuit" jusqu'a 4 joueurs a 20 envois par seconde`: 2 to 16 players; 10 to 30 sends per second (20 by
  default). `pour connecte` or `pour joueur et arbitre` at the end of the line restrict the room (the same guards as a
  route: session, role, rate limits); without `pour`, anyone can join, no account needed.
- `quand un joueur rejoint "circuit" :` and `quand un joueur quitte "circuit" :` see `joueur` (`id`, `nom`, `compte`).
  `refuser "…"` in `rejoint` refuses the entry: the page receives the reason.
- `quand un evenement "tour" arrive dans "circuit" :`: this event goes to the server only, which validates it. It sees
  `joueur` and `evenement`; `refuser` drops it and nothing is relayed.
- `a chaque pas de "circuit" :` runs at the room's rate, with `ecart` (1/rate): the server can decide there (leaving
  the track, a finish line).
- In these blocks, `joueurs du salon` is the list of all players (with their latest state), and
  `envoyer evenement "…" [avec …] au salon` sends to everyone, sender included (`expediteur` is then `"serveur"`).
  Each block runs in a transaction, like a websocket.

In a page:

- `creer un salon "circuit" dans code_salon` opens a private room, joins it and stores its code (6 characters);
  `rejoindre le salon "circuit" avec code c` joins with that code; `rejoindre le salon "circuit"` joins the first open
  room with space left (or opens one). A full room, an unknown code, a refused entry: an error that `essayer` catches
  (`raison`). `quitter le salon` leaves.
- `partager moi avec le salon`: the record is sent at the room's rate (only when it changed, and at least once per
  second); 4 KiB at most.
- `joueurs du salon`: the **other** players, each with `id`, `nom` ("Joueur 1", "Joueur 2"… unless the player shares a
  `nom` field), `latence` (milliseconds, measured by the server), `connecte` (false while reconnecting) and the fields
  they share. `x`, `y`, `z` and `rotation` are smoothed (others are shown 100 ms behind, between two received states;
  rotation turns the shortest way).
- `si le salon est connecte :`: false before joining, while reconnecting, after `quitter le salon`.
- `envoyer evenement "tour" avec fiche avec … au salon` (or without `avec`): reliable and in order; the sender does not
  receive it. `quand un evenement "tour" arrive :` sees `evenement` (the record) and `expediteur` (the sender's `id`).
- A dropped connection: the app comes back by itself (0.5 s, 1 s, 2 s, then every 5 s) and the server keeps its place
  for 15 seconds; missed events are sent again, and the ones it had sent are not duplicated.

The server target (`--cible serveur`) serves rooms at `/humalis/salons/<nom>` (`wss://` behind HTTPS). It checks every
message: a JSON record (state up to 4 KiB, event up to 16 KiB), an event name that the file sends, at most two states
per tick of the rate and thirty events per second; beyond that, the connection is closed. Resume tokens are signed by
`@astratra/security`. `HUMALIS_SALONS_MAX` caps the number of open rooms (1,000). A room lives in the memory of one
server instance: with several instances, keep each player on the same one. `humalis lancer` serves rooms in memory.

Who it is for: cooperative games, races or arenas between friends, slow games. Not a millisecond-precise competitive
shooter, nor a world of hundreds of players. Produced for web and desktop (Humalis engine), Apple
(URLSessionWebSocketTask), Android (OkHttp) and Windows (ClientWebSocket); the static site refuses
it. The [arena example](../exemples/jeux/salon/salon.humalis) brings up to four players together;
`npm run essai:salons` plays it in three Chromium windows connected to the real server target.

## 9. Variables and calculations

### Variables

```humalis
page "profile" :
    variable score = 12
    variable firstname = "Sam"
    variable logged_in = faux
    variable price = 12,50
    titre "Hello {firstname}!"
    texte "Your score: {score}"
```

A variable (`variable`) holds a number, a text, `vrai` (true) or `faux`
(false), a list, a record, or `rien` (nothing). Decimal numbers use a comma,
the French way: `12,50`. Inside a text, `{firstname}` shows the variable's
value.

A name cannot be one of the small French words Humalis skips so the code reads
like a sentence: `le`, `la`, `les`, `un`, `une`, `des`, `de`, `du`, `a`, `au`,
`aux`, `se`. Write `variable total = 0`, not `variable a = 0`.

### Changing a variable

```humalis
page "counter" :
    variable clicks = 0
    titre "Counter"
    texte "You clicked {clicks} times"
    bouton "Click"
    bouton "Reset"
    quand l'utilisateur clique sur "Click" :
        changer clicks par clicks + 1
    quand l'utilisateur clique sur "Reset" :
        changer clicks par 0
```

`changer clicks par …` means "change clicks to …".

A variable can also be declared in a block, a window or a form, next to what uses it. Inside a
`pour chaque`, an event cannot change such a variable: the page would have only one for every row.
Put the row in a component, where each copy keeps its own.

### Calculations that update themselves

`calcul` declares a value computed from others: it updates when they change.

```humalis
page "cart" :
    variable price = 12
    variable quantity = 3
    calcul total = price * quantity
    titre "Cart"
    texte "Total: {total}"
    bouton "One more"
    quand l'utilisateur clique sur "One more" :
        changer quantity par quantity + 1
```

A `calcul` can also be written inside a `si`, a block or a `pour chaque`, next to what uses it.
The events of the same place read it, and so does the starting value of a field:

```humalis
page "orders" :
    variable orders = [fiche avec nom "Table" et prix 80, fiche avec nom "Lamp" et prix 20]
    variable choice = ""
    titre "Orders"
    pour chaque c dans orders :
        calcul discount = c.prix * 0,1
        texte "{c.nom}: {discount en euros} off"
        bouton "Choose {c.nom}" avec nom "choose"
        quand l'utilisateur clique sur "choose" :
            changer choice par "{c.nom}, {discount en euros} less"
    texte choice
```

`quand la page se charge`, a keyboard key and the closing of a window happen for the whole page:
inside a `pour chaque`, they do not know the row. Put the row in a component.

Operations: `+`, `-`, `*`, `/` and parentheses. Numbers are displayed the
French way: `14 000`, `4,5`.

### The value by choice

`… si … sinon …` ("… if … else …") picks a value from a condition. Alone at the
end of a line (a `calcul`, a `variable`, `rendre`, `changer … par`), it is written
as is; elsewhere (a text, an option, a button's icon), in parentheses.

```humalis
theme :
    mode automatique

page "player" :
    variable playing = faux
    variable mark = 12
    calcul state = "Playing" si playing sinon "Paused"
    calcul grade = "good" si mark est superieur a 14 sinon "fair" si mark est superieur a 10 sinon "pass"
    titre "Player"
    texte ("Good evening" si theme est sombre sinon "Good day")
    texte "{state}, {grade}"
    bouton icone ("pause" si playing sinon "lecture_media") avec nom "Play" et description ("Pause" si playing sinon "Play the episode")
    quand l'utilisateur clique sur "Play" :
        changer playing par non playing
```

- Both values have the same type: a text and a number do not mix.
- A choice can follow another: `"a" si x sinon "b" si y sinon "c"`.
- The button stays the same: only its icon and the name read aloud change, so
  keyboard focus and screen readers keep their place. Each icon of the choice is
  written by its name; an icon taken from a variable is refused. A component can receive its own.

### Constants

A `constante` never changes. Written at the top of the file, it serves every
page, every function and the `programme :`.

```humalis
constante shipping = 5

page "cart" :
    variable price = 40
    calcul total = price + shipping
    titre "Cart"
    texte "Shipping: {shipping en euros}"
    texte "Total: {total en euros}"
```

Written at the top of the file, before the pages, a calculation applies to every
page, the header and the footer:

```humalis
variable cart = [] avec partagee
calcul items = nombre de cart

page "home" :
    titre "Home"
    texte "{items} items"
```

Between braces, a text also accepts a calculation: `{nombre de cart}`,
`{row.price * row.quantity}`, `{price * 2 en euros}`.

### Number calculations

```humalis
page "grades" :
    variable grades = [12, 15, 9]
    variable roll = 1
    calcul average = moyenne de grades
    calcul rounded = arrondi de average a 1 chiffres
    calcul best = maximum de grades
    calcul total = somme de grades
    titre "My grades"
    texte "Average {rounded}, best {best}, total {total}"
    texte "Dice: {roll}"
    bouton "Roll the dice"
    quand l'utilisateur clique sur "Roll the dice" :
        changer roll par hasard entre 1 et 6
```

On a list of records or data, these calculations read a field: `somme de panier.prix`, even when `panier` starts empty (`variable panier = []`).

`moyenne de` (average of), `arrondi de … a 1 chiffres` (rounded to 1 digit),
`maximum de`, `minimum de`, `somme de` (sum of), `hasard entre 1 et 6`
(random between 1 and 6). Rounding works on the number as it is written, and a
half moves away from zero: 1.005 gives 1.01 and -2.5 gives -3, on every target.

Square root, remainder and integer division:

```humalis
page "measures" :
    calcul diagonal = racine de (3 * 3 + 4 * 4)
    calcul packs = quotient de 17 par 5
    calcul left = reste de 17 par 5
    titre "Measures"
    texte "Diagonal: {diagonal}"
    texte "17 items: {packs} packs of 5, {left} left"
```

`racine de` (square root of), `quotient de a par b` (integer division, rounded toward zero:
`quotient de -7 par 2` is -3), `reste de a par b` (remainder, with the sign of `a`:
`reste de -7 par 2` is -1). Dividing by zero or taking the root of a negative number is an
error: written as is, the compiler refuses it; computed, the app says why.

---

## 10. Records, text, money and dates

### Records

A record (`fiche`) groups several values under one name. Read each value with
a dot.

```humalis
page "customer" :
    variable customer = fiche avec name "Sam" et city "Leeds" et address (fiche avec street "Lime Street" et number 12)
    titre "Customer"
    texte "{customer.name}, {customer.address.number} {customer.address.street}, {customer.city}"
    bouton "Move"
    quand l'utilisateur clique sur "Move" :
        changer customer.city par "York"
```

### Text

```humalis
page "text" :
    variable name = "Sam Taylor"
    calcul loud = majuscules de name
    calcul quiet = minuscules de name
    calcul size = longueur de name
    calcul polite = remplacer "Sam" par "Mr" dans name
    titre "Text"
    texte "{loud}, {quiet}, {size} letters, {polite}"
    si name contient "Taylor" :
        texte "The Taylor family"
```

`majuscules de` (uppercase), `minuscules de` (lowercase), `longueur de`
(length), `remplacer "a" par "b" dans …` (replace), `contient` (contains).

`initiales de` keeps the first letter of each word: "Head Office" gives "HO".

```humalis
page "team" :
    variable department = "Head Office"
    calcul short = initiales de department
    titre "The team"
    texte "{short}: {department}"
```

### Splitting, joining, reading a character

```humalis
page "words" :
    variable sentence = "  the cat sleeps  "
    calcul clean = sans espaces de sentence
    calcul words = decouper clean par " "
    calcul line = joindre words avec ", "
    calcul first = caractere 1 de clean
    calcul start = caracteres 1 a 3 de clean
    calcul where = place de "cat" dans clean
    calcul age = en nombre de "42"
    titre "Words"
    texte "{nombre de words} words: {line}"
    texte "{first}, {start}, “cat” at position {where}, {age + 1}"
```

- `decouper text par ","` (split by) gives the list of pieces; `par ""` gives each character.
- `joindre list avec ", "` (join with) puts the items end to end (a number is written as in JSON: 3.5).
- `caractere 3 de text` and `caracteres 2 a 5 de text` (character 3 of, characters 2 to 5 of) count
  from 1, like `element 3 de list`; outside the text, an error says why.
- `place de "x" dans text` (place of … in) gives the position of the first “x”, or 0.
- `sans espaces de text` (without spaces) trims spaces and line breaks at both ends.
- `en nombre de text` (as a number) reads a written number (“4,5”, “4.5”, “14 000”); a text that
  isn't one is an error that says so.

### JSON

```humalis
page "json" :
    variable raw = "[12, 15, 9]"
    calcul grades = lire json raw
    calcul written = en json de grades
    titre "JSON"
    texte "{nombre de grades} grades, rewritten: {written}"
```

`lire json text` (read JSON) gives the value (list, record, text, number, true or false, nothing); badly
written JSON is an error that says so. `en json de value` (as JSON) writes the value as JSON, record keys in
alphabetical order (the same text on every target). A brace inside a Humalis text is a slot (`{name}`):
JSON with braces is better read from a file.

### XML

```humalis
programme :
    variable flux (element xml) = lire xml "<rss version='2'><canal><article>Été &amp; thé</article></canal></rss>"
    afficher flux.nom
    si flux a l'attribut "version" :
        afficher attribut "version" de flux
    variable canal (element xml ou rien) = premier enfant "canal" de flux
    si canal est different de rien :
        pour chaque article dans enfants "article" de canal :
            afficher texte de article
    afficher nombre de enfants de flux
    variable sortie = xml "commande" avec attribut "id" vaut "42" et attribut "etat" vaut "en cours"
    ajouter xml "ligne" avec texte "1 < 2" a sortie
    afficher en xml de sortie
```

`lire xml` returns the root element. Its `.nom` field keeps the prefix, as in `atom:link`.
`texte de` collects the element’s text and its descendants’ text in document order.
`enfants de` returns direct child elements. Add a quoted name to select children by name.
`premier enfant` returns the first matching child or `rien`. `attribut` returns the attribute’s
value or `rien`. An attribute with an empty value is still present.

`xml "nom"` creates an element. Write attributes first, followed by `avec texte`. `ajouter … a …`
adds a copy of the child. `en xml de` emits the XML 1.0 UTF-8 declaration and escapes text and attributes.

The reader rejects DTDs and limits nesting to 256 elements. Qualified names are compared with
their prefixes and namespace URIs are left unresolved. XML phrases work in command-line
programs, on the server and in web and native pages. Use `en xml de` to store the document as text.

### A value over several lines

Inside brackets or parentheses, a value continues on the next lines, indented more than the first one.
The closing bracket returns to the starting level, or stays at the end of the last line.

```humalis
page "subjects" :
    variable subjects = [
        "Maths",
        "French",
        "Sciences"
    ]
    titre "Subjects"
    pour chaque s dans subjects :
        texte s
```

A comma separates two items; there is none after the last one.

### Dictionaries

A record has fields written in advance; a dictionary fills up while the program runs: a key (a text) gives a
value.

```humalis
fonction count avec words :
    variable tally = dictionnaire vide
    pour chaque word dans words :
        si tally a la cle word :
            changer valeur de word dans tally par valeur de word dans tally + 1
        sinon :
            changer valeur de word dans tally par 1
    rendre tally

page "tally" :
    calcul tally = count(["apple", "pear", "apple"])
    calcul fruits = cles de tally
    titre "Tally"
    pour chaque fruit dans fruits :
        texte "{fruit}: {valeur de fruit dans tally}"
```

- `dictionnaire vide` (empty dictionary) creates one; `valeur de key dans d` (value of … in) reads a value
  (nothing when the key is missing); `changer valeur de key dans d par v` changes it; `si d a la cle k :`
  (has the key) tests a key.
- `cles de d` (keys of) gives the keys **in alphabetical order**, the same on every target.
- Like a list, a function's own dictionary changes in place; in a page it is replaced, so the page sees the
  change. A value read from JSON is read the same way.

### Money and plurals

Inside a text, `{price en euros}` writes an amount, and `{count item}` agrees
the word with the number: "1 item", "3 items".

```humalis
page "cart" :
    variable price = 1234,5
    variable count = 3
    titre "Cart"
    texte "{count item} for {price en euros}"
```

The currencies: `euros`, `dollars` and `FC` (Congolese franc). Amounts follow
the page's language (`1 234,50 €` on a French page, `€1,234.50` on an English
one); the plural follows it too.

`{total en lettres}` writes a number in words: 71 gives "soixante et onze" on a
French page, "seventy-one" on an English one. `avec majuscule` capitalises the
first letter.

```humalis
page "cheque" :
    variable total = 80
    titre "Cheque"
    texte "{total en lettres avec majuscule} euros"
```

### Dates

```humalis
page "delivery" :
    variable ordered = maintenant
    calcul day = aujourd'hui
    calcul delivery = aujourd'hui plus 3 jours
    calcul reminder = delivery moins 1 semaine
    calcul wait = jours entre day et delivery
    titre "Delivery"
    texte "Delivered on {delivery}, in {wait} days"
    texte "Ordered {ordered depuis}"
```

`maintenant` (now), `aujourd'hui` (today), `plus 3 jours` (plus 3 days),
`moins 1 semaine` (minus 1 week), `jours entre` (days between). Dates follow
the page's language ("2 novembre 2026" in French, "2 November 2026" in
English); `{ordered depuis}` writes "il y a 5 minutes" on a French page,
"5 minutes ago" on an English one. You can shift by `jours` (days), `semaines` (weeks)
or `mois` (months). The number can come from a variable, a field
(`leave.start plus leave.days jours`) or a calculation in parentheses (`start plus (delay + 1) jours`).

`{day en date longue}` writes the date with the day of the week: "lundi 9
novembre" in French, "Monday 9 November" in English. `avec majuscule`
capitalises the first letter, for the start of a sentence.

```humalis
page "calendar" :
    calcul day = aujourd'hui
    titre "Calendar"
    texte "{day en date longue avec majuscule}"
```

`en date longue`, `en lettres`, `avec majuscule` and `initiales de` follow the
page's language (see [several languages](#28-several-languages)).

`heure de reunion` returns 24-hour text (“HH:MM”) in the device’s or
server’s time zone. Add `a "Europe/Paris"` to read the same instant in
another zone. `fuseau horaire` returns the local IANA time zone name.

The day of an instant is the device's day too: `2026-12-10T23:00:00Z` reads "11 December 2026" in Paris and
"10 December 2026" in New York, wherever a date is read (`{d}`, `en date longue`, `plus 3 jours`, `jours entre`,
`jour du mois de`, a `champ date`). A day on its own (`2026-12-10`) never shifts: keep that form for a birthday or a
holiday. On the server, days are counted in UTC.

`date et heure` takes `YYYY-MM-DD HH:MM` text and an IANA time zone. A
malformed date or a quoted unknown zone is reported at compile time. Computed
texts are checked at run time. A value placed in this text is written as is:
`date et heure "{demain} 00:00" a fuseau horaire` keeps the date as
`YYYY-MM-DD`. When clocks change, a skipped minute is rejected
and a repeated minute selects the earlier instant. The C target requires POSIX
for these operations, which are unavailable in WebAssembly.

```humalis
programme :
    variable reunion = date et heure "2026-12-15 09:30" a "America/New_York"
    afficher heure de reunion a "Europe/Paris"
    afficher fuseau horaire
```

---

## 11. Conditions

```humalis
page "result" :
    variable grade = 8
    titre "Result"
    si grade est inferieure a 10 :
        texte "Needs work"
    sinon :
        texte "Passed"
```

`sinon si` ("otherwise if") adds a case. The first one that is true wins, and `sinon`
comes once, at the end. It works in a page, an event, a function, a program and a
server rule:

```humalis
page "honours" :
    variable grade = 13
    titre "Honours"
    si grade est superieur ou egal a 16 :
        texte "Excellent"
    sinon si grade est superieur ou egal a 14 :
        texte "Good"
    sinon si grade est superieur ou egal a 10 :
        texte "Passed"
    sinon :
        texte "Needs work"
```

`si` means "if", `sinon` "otherwise".

### Comparisons

| Write | Meaning |
|---|---|
| `est egal a` | = |
| `est different de` | ≠ |
| `est superieur a`, `est inferieur a` | > and < |
| `est superieur ou egal a`, `est inferieur ou egal a` | ≥ and ≤ |
| `est vide` | an empty list or text |
| `est rien` | no value |
| `est vrai`, `est faux` | for `vrai` and `faux` |
| the name alone (`si actif :`) | same as `est vrai` |
| `est dans [ … ]` | is one of the list |
| `contient` | the text or list contains |
| `commence par`, `finit par` | the start or the end of the text |
| `ne contient pas`, `ne commence pas par`, `ne finit pas par` | the opposite |

The feminine forms `supérieure` and `inférieure` work too.

### Combining and negating

```humalis
page "stock" :
    variable stock = 3
    variable price = 15
    variable category = "dresses"
    variable cart = ["Dress"]
    titre "Stock"
    si stock est superieur a 0 et price est inferieur a 20 :
        texte "Good deal"
    si stock est inferieur ou egal a 5 et stock est superieur a 0 :
        texte "Almost sold out"
    si cart est vide ou stock est egal a 0 :
        texte "Nothing to order"
    si category est dans ["dresses", "skirts"] :
        texte "Fashion"
    si cart n'est pas vide :
        texte "Cart filled"
```

`et` (and) comes before `ou` (or), as in mathematics; parentheses group
otherwise: `si stock est egal a 0 et (panier est vide ou prix est superieur a 20) :`.
`n'est pas` means "is not".

A value that is `vrai` (true) or `faux` (false) can be tested on its own:
`si actif :` means `si actif est vrai :`, and `si non actif :` its opposite. It
combines like a comparison, with `et` and `ou`, and also works for a record's
field (`si p.actif :`).

A calculation can hold the result of a comparison: it is `vrai` or `faux`, and
can then be read in a `si`. `non` (not) gives the opposite of a true or false
value.

```humalis
page "shop" :
    variable open = faux
    variable role = "manager"
    variable holidays = faux
    calcul is_boss = role est dans ["manager", "director"]
    calcul closed = non open
    calcul paused = closed ou holidays
    titre "Shop"
    si is_boss :
        bouton "Open or close"
    si closed et non holidays :
        texte "Closed for today"
    si paused :
        texte "Back soon"
    quand l'utilisateur clique sur "Open or close" :
        changer open par non open
```

Such a calculation is not a number: `is_boss * 2` is refused at compile time.
On its own, a number or a text is not a condition: `si price :` is refused;
write a comparison instead (`si price est superieur a 0 :`).

---

## 12. Lists and loops

### Showing a list

```humalis
page "products" :
    variable products = ["Apple", "Banana", "Orange"]
    titre "Our fruit"
    pour chaque name dans products :
        texte name
```

`pour chaque … dans …` means "for each … in …".

### Counting from 1 to N

```humalis
page "volumes" :
    variable volumes = 4
    titre "Volumes"
    pour chaque n de 1 a volumes :
        texte "Volume {n}"
```

`de 1 a volumes` gives the integers from start to end, end included; nothing when the end is
smaller. In a page, the loop stops at 10,000 rounds (on the server, beyond that, the action is
refused). In a [function](#13-functions), it goes all the way, with no cap.

### Adding, removing, counting

```humalis
page "cart" :
    variable cart = []
    calcul total = nombre de cart
    titre "Cart"
    texte "{total item} in the cart"
    bouton "Add an apple"
    bouton "Remove an apple"
    quand l'utilisateur clique sur "Add an apple" :
        ajouter "Apple" à cart
    quand l'utilisateur clique sur "Remove an apple" :
        retirer "Apple" de cart
    si cart est vide :
        texte "The cart is empty"
```

`ajouter … à` (add to), `retirer … de` (remove from), `nombre de` (count of).

`retirer` removes the **first** equal element, and leaves the list unchanged if there is none. A record or a list
is compared by its content, as with `est egal a`; `contient` and `est dans` do the same.

### Reading and changing by position

The first place of a list is item 1, like `premier de` and `pour chaque n de 1 a …`.

```humalis
page "podium" :
    variable runners = ["Awa", "Léo", "Mina"]
    calcul second = element 2 de runners
    calcul boxes = liste de 3 fois 0
    titre "Podium"
    texte "Second: {second}"
    texte "{nombre de boxes} boxes"
    bouton "Swap the first two"
    quand l'utilisateur clique sur "Swap the first two" :
        changer element 1 de runners par second
        changer element 2 de runners par "Awa"
```

- `element i de list` (item i of) reads a position; `element (i + 1) de list` computes one.
- `changer element i de list par value` replaces the item at that position.
- `liste de n fois value` (list of n times) gives a list of n times the same value (n a whole
  number, zero or more).
- A position outside the list (0, or more than `nombre de list`) is an error that says so:
  "the list has 3 items, from position 1 to 3". In an Apple, Android or Windows app, an error
  while displaying (this position, an unreadable date) closes nothing: the value is empty, and
  the device log says why.

In a function, a list of its own (declared in the function, or received as a parameter) changes
in place: `ajouter` and `changer element … de` don't copy it. A received list is copied once, at
the start: the caller's list doesn't move. As everywhere in Humalis, another variable never sees
these changes (`variable kept = l`, then `ajouter 3 à l`: `kept` stays as before). The
[lists and numbers example](../exemples/listes-et-nombres.humalis) sorts a list with a merge
sort written this way.

### Sorting, filtering, picking

```humalis
page "catalogue" :
    variable products = [fiche avec name "Book" et price 12, fiche avec name "Pen" et price 2, fiche avec name "Notebook" et price 5]
    calcul by_price = trier products par price
    calcul priciest_first = trier products par price decroissant
    calcul cheap = products dont price est inferieur a 10
    calcul showcase = les 2 premiers de by_price
    calcul book = premier de products dont name contient "Bo"
    calcul sale = products dont price est inferieur a 10 et name contient "P"
    calcul small = trier (products dont price est inferieur a 10) par price
    titre "Catalogue"
    texte "Found: {book.name}"
    pour chaque p dans showcase :
        texte "{p.name}: {p.price en euros}"
```

`trier … par` (sort by, `decroissant` descending), `dont` (whose: filters a
list), `les 2 premiers de` (the first 2 of), `premier de` (first of).

A `dont` condition combines like an `si` one, with `et`, `ou` and parentheses;
each side can transform the field (`minuscules de`, lower case of):

```humalis
page "search" :
    variable q = ""
    variable series = [fiche avec title "Frieren" et japanese_title "フリーレン"]
    calcul found = series dont minuscules de title contient q ou japanese_title contient q
    titre "Search"
    champ "Search"
    quand l'utilisateur ecrit dans "Search" :
        changer q par minuscules de champ "Search"
    pour chaque s dans found :
        texte s.title
```

### Grouping

```humalis
page "departments" :
    variable products = [fiche avec name "Dress" et category "Fashion", fiche avec name "Lamp" et category "Home", fiche avec name "Skirt" et category "Fashion"]
    calcul departments = grouper products par category
    titre "Our departments"
    pour chaque department dans departments :
        soustitre department.nom
        pour chaque p dans department.elements :
            texte p.name
```

`grouper … par` (group by) gives a list of groups; each group has a `nom`
(its name) and its `elements`.

### Loops inside an action

Inside an event or a function you can also repeat, loop while a condition
holds, and choose according to a value:

```humalis
page "game" :
    variable points = 0
    variable day = "saturday"
    titre "Game"
    texte "Points: {points}"
    bouton "Play"
    quand l'utilisateur clique sur "Play" :
        repeter 3 fois :
            changer points par points + 1
        tant que points est inferieur a 10 :
            changer points par points + 2
        selon day :
            cas "saturday" ou "sunday" :
                afficher "Have a nice weekend"
            cas "monday" :
                afficher "Have a nice week"
```

`repeter 3 fois` (repeat 3 times), `tant que` (while), `selon … cas …`
(switch … case …). `arreter` leaves a loop; `passer au suivant` skips to the
next turn.

Inside a loop, changing an item changes it in the list:

```humalis
page "trafic" :
    variable trafic = [fiche avec nom "Rouge" et z 1, fiche avec nom "Bleue" et z 8]
    titre "Trafic"
    pour chaque auto dans trafic :
        texte "{auto.nom} : {auto.z}"
    bouton "Avancer"
    quand l'utilisateur clique sur "Avancer" :
        pour chaque auto dans trafic :
            changer auto.z par auto.z + 1
            si auto.z est superieur a 10 :
                retirer auto de trafic
```

- This works for a list of records, numbers or texts, for `trafic dont z est superieur a 5`, and for the list held by
  a record (`pour chaque balle dans jeu.balles`).
- The loop can remove the item of the current turn. Remove the others in a separate loop.
- A computed list (`trier trafic par z`) is not kept anywhere: store it in a variable first.

In the page, the button of a row changes the record of that row, even when the list shown is sorted or filtered:

```humalis
page "taches" :
    variable taches = [fiche avec nom "Bread" et fait faux, fiche avec nom "Milk" et fait faux]
    calcul restantes = trier (taches dont fait est faux) par nom
    titre "Shopping"
    pour chaque t dans restantes :
        texte t.nom
        bouton "Done" avec nom "fait"
        quand l'utilisateur clique sur "fait" :
            changer t.fait par vrai
    texte "{nombre de restantes} left to buy"
```

`selon` also works in a page, to show what matches a value:

```humalis
page "order" :
    variable status = "delivered"
    titre "Order"
    selon status :
        cas "delivered" :
            texte "Your order has arrived."
        cas "cancelled" ou "refused" :
            texte "Your order did not go through."
        sinon :
            texte "Your order is on its way."
```

`non` reverses a condition: `si non active :` or `si non price est egal a 0 :`.

---

## 13. Functions

### A calculation function

It returns a value with `rendre`. It is written at the top of the file and
serves every page.

```humalis
fonction price_with_tax avec amount :
    rendre amount * 1,2

fonction discount avec price et rate :
    rendre price - price * rate / 100

page "shop" :
    variable price = 50
    calcul with_tax = price_with_tax(price)
    calcul sale = discount(with_tax, 10)
    titre "Shop"
    texte "{with_tax en euros}, on sale {sale en euros}"
```

### An action function

Without `rendre`, a function is a sequence of actions, called alone on a line
of an event:

```humalis
variable cart = ["Book"] avec partagee

fonction empty_cart :
    changer cart par []
    afficher "Cart emptied"

page "cart" :
    calcul n = nombre de cart
    titre "Cart"
    texte "{n item}"
    bouton "Empty"
    quand l'utilisateur clique sur "Empty" :
        empty_cart()
```

The variables it declares are its own: each call gets its own. A `variable depart` in the
function clashes neither with a `variable depart` in the event that calls it nor with a `calcul`
of the same name in the page, even when the function is written in another file.

### The types of a function

A type declared at the top of the file gives a shape to a record: `type article :`, then its
fields, indented, each with its type. `article avec nom "Livre" et prix 12` creates a value, and
the compiler checks that every field is given, with the right type.

The type of a received value is written in parentheses after its name, and `rend` gives the type
of the returned value. Both are optional; when written, the compiler checks every call and every
`rendre`.

```humalis
type article :
    nom : texte
    prix : nombre
    quantite : nombre

fonction line_total avec ligne (article) rend nombre :
    rendre ligne.prix * ligne.quantite

page "cart" :
    variable cart = [article avec nom "Notebook" et prix 3 et quantite 4, article avec nom "Bag" et prix 25 et quantite 1]
    calcul first_total = line_total(element 1 de cart)
    titre "Cart"
    texte "First line: {first_total en euros}"
```

Types: `texte`, `nombre`, `booleen`, `date`, `liste de …` (`liste de nombres`, `liste de
articles`), `dictionnaire`, `fonction`, or a declared type. A type cannot yet contain a value of
its own type.

A `date` received by a function is formatted in a text, like a date read in the page: `rendre
"Created on {day}"` gives "Created on 4 mars 2026" ("4 March 2026" in the English version of a site). To keep it as it is (`2026-03-04`), receive it
as a `texte`.

### A function passed as a value

A function is given to another like any value: by its name, without parentheses, or written in
place between parentheses, with `donne`: `(n donne n * 2)`, `(x et y donne x + y)`. The function
that receives it calls it with parentheses.

```humalis
fonction apply avec rule (fonction) et amount (nombre) rend nombre :
    rendre rule(amount)

fonction loyalty_discount avec amount :
    rendre amount * 0,9

page "checkout" :
    variable total = 52
    calcul loyal = apply(loyalty_discount, total)
    calcul sales = apply((m donne m * 0,8), total)
    titre "Checkout"
    texte "{loyal en euros} with the card, {sales en euros} during the sales"
```

Four phrases go through a list with a function:

```humalis
page "grades" :
    variable grades = [12, 7, 15, 9]
    calcul doubled = transformer grades avec (n donne n * 2)
    calcul good = filtrer grades avec (n donne n est superieur a 10)
    calcul ranked = trier grades avec (n donne n) decroissant
    calcul total = cumuler grades avec (sum et n donne sum + n) depuis 0
    titre "Grades"
    texte "{joindre doubled avec ", "}; {nombre de good} good; {joindre ranked avec ", "}; total {total}"
```

- `transformer l avec f`: the value `f` returns for each element, in order.
- `filtrer l avec f`: the elements for which `f` returns true.
- `trier l avec f`: by the number or text `f` returns for each element (`decroissant` possible);
  two equal elements keep their order.
- `cumuler l avec f depuis v`: `f` receives the running total, then the element, and returns the
  new total.

### Refusing

`refuser "…"` stops a function (or an event, or a program) with a message. `essayer … si erreur`
catches it, and `raison` gives the message:

```humalis
fonction withdraw avec balance (nombre) et amount (nombre) rend nombre :
    si amount est superieur a balance :
        refuser "Insufficient balance: {amount - balance} € missing"
    rendre balance - amount

page "account" :
    variable balance = 50
    variable message = ""
    titre "Account"
    texte "Balance: {balance en euros}"
    texte message
    bouton "Withdraw 80 €"
    quand l'utilisateur clique sur "Withdraw 80 €" :
        essayer :
            changer balance par withdraw(balance, 80)
        si erreur :
            changer message par raison
```

Without `essayer`, in an event, the message is shown and the event stops, as after a request the
server refused; a form keeps what was typed. A program stops with code 1 and writes the message.

### Waiting, and doing several things at once

In an event or a program, `attendre 2 secondes` makes what follows wait. The lines of an
`en meme temps :` block start together, and what follows waits until they have all finished: two
requests, for example, do not wait for each other.

```humalis
page "home" :
    titre "Preparing"
    variable state = "Ready."
    variable small = 0
    variable large = 0
    texte state
    bouton "Prepare"
    quand l'utilisateur clique sur "Prepare" :
        attendre 1 seconde
        en meme temps :
            changer small par 10
            changer large par 1000
        changer state par "Done."
```

### A type with several forms

Under `type forme :`, each line `cercle avec rayon : nombre` is a form, with its fields; a form
without fields is written alone (`point`). `cercle avec rayon 2` creates a value, and `selon` handles it
case by case: inside `cas cercle :`, its fields can be read. Without `sinon :`, every form has its case,
and the compiler names the missing one.

```humalis
type forme :
    cercle avec rayon : nombre
    rectangle avec largeur : nombre et hauteur : nombre
    point

fonction area avec f (forme) rend nombre :
    selon f :
        cas cercle :
            rendre pi * f.rayon * f.rayon
        cas rectangle :
            rendre f.largeur * f.hauteur
        cas point :
            rendre 0

page "shapes" :
    titre "Shapes"
    variable figures = [cercle avec rayon 2, rectangle avec largeur 3 et hauteur 4, point]
    calcul areas = transformer figures avec area
    texte "{joindre areas avec ", "}"
```

`f.forme` gives the name of a value's form.

### Tuples

A tuple groups at least two values, which may have different types. The comma
distinguishes it from a parenthesized calculation. Between two numbers, a
space after the comma distinguishes `(3, 4)` from the decimal `(3,4)`. `variable (q, r) = …`
binds the elements to variables in order. `element 2 de point` reads the
second element. Write the position as an integer, starting at 1. The compiler
checks the position and the number of variables.

Write a tuple type as `(nombre, texte)`, for example
`rend (nombre, texte)` or `avec point ((nombre, texte))`. A data field can
also use that type, for example `position : (nombre, texte)`.

```humalis
fonction division avec dividende (nombre) et diviseur (nombre) rend (nombre, nombre) :
    rendre (quotient de dividende par diviseur, reste de dividende par diviseur)

programme :
    variable (q, r) = division(17, 5)
    afficher "{q} reste {r}"
    variable point = (3, "nord")
    afficher element 2 de point
```

### The methods of a type

A function written in the block of a type, after its fields, is a method: it is called with a dot,
`mien.deposer(5)`. In its body, each field is read by its name (`solde`), another method of the type
is called without a dot (`deposer(solde)`), and `ce compte` is the whole record (`cette forme`,
`cet objet`, depending on the type's name).

```humalis
type compte :
    titulaire : texte
    solde : nombre

    fonction deposer avec montant (nombre) :
        changer solde par solde + montant

    fonction retirer avec montant (nombre) rend booleen :
        si montant est superieur a solde :
            rendre faux
        changer solde par solde - montant
        rendre vrai

    fonction description rend texte :
        rendre "{titulaire} : {solde} €"

programme :
    variable mien = compte avec titulaire "Camille" et solde 10
    mien.deposer(5)
    variable ok = mien.retirer(3)
    afficher mien.description()
```

- A record is a copied value: a method that changes a field puts the changed record back in its
  place. So it is called on a variable, a field (`banque.principal.deposer(5)`) or a list element
  (`(element 2 de comptes).deposer(5)`), alone on a line; if it also returns a value, in
  `variable ok = mien.retirer(3)`.
- A method follows the rules of a calculation function: it shows nothing and sends nothing. It
  returns a value, changes a field, or both.
- In a type with several forms, a method uses `selon cette forme :`, and each `cas` reads the fields
  of its form by their names.

### Roles

A role says what a type can do: `role affichable :`, then signatures, without a body. A type promises
it with `qui respecte`, and writes each of its functions; the compiler names the one that is missing
or different. A function that receives an `affichable` then accepts any value of a type that respects
it, and `chose.description()` calls the method of the right type.

```humalis
role affichable :
    fonction description rend texte

type compte qui respecte affichable :
    titulaire : texte
    solde : nombre

    fonction description rend texte :
        rendre "{titulaire} : {solde} €"

type livret qui respecte affichable :
    titulaire : texte
    taux : nombre

    fonction description rend texte :
        rendre "livret de {titulaire} à {taux} %"

fonction montrer avec chose (affichable) rend texte :
    rendre "→ {chose.description()}"

programme :
    variable mien = compte avec titulaire "Camille" et solde 10
    variable choses (liste de affichables) = [mien, livret avec titulaire "Lou" et taux 3]
    pour chaque chose dans choses :
        afficher montrer(chose)
```

- A role is written wherever a type is written: a received value, `rend`, a field, `liste de
  affichables`, and a variable: `variable choses (liste de affichables) = […]`.
- On a value of a role, only its functions are called; `chose.forme` gives the name of its type
  ("compte"). In JSON it is written `{"forme": "compte", "compte": {…}}`, and reads back as is.
- Two types that respect the same role may have fields with the same name and different types.

### Numbers, dates and patterns

```humalis
page "tools" :
    titre "Tools"
    variable day = "2026-07-14"
    variable order = "Order 12, then 345"
    texte "{puissance de 2 par 10}, {valeur absolue de -4}, {arrondi inferieur de 3,7}, {arrondi superieur de 3,2}"
    texte "{sinus de (pi / 2)}, {cosinus de 0}, {hasard entre 1 et 6 avec la graine 42}"
    texte "{jour du mois de day}/{mois de day}/{annee de day} is a {jour de la semaine de day}."
    texte "{joindre (trouver le motif "[0-9]+" dans order) avec " and "}"
    texte "{remplacer le motif "([0-9]+)" par "no. $1" dans order}"
```

- `hasard entre 1 et 6 avec la graine 42` gives the same sequence on every run, the same on every
  target: for a replayable game, or a test.
- Dates are written YYYY-MM-DD; `jour de la semaine de d` gives the French day name.
- Patterns are regular expressions, written as in JavaScript: `si t correspond au motif "^[0-9]+$" :`,
  `trouver le motif … dans t`, `remplacer le motif … par … dans t` (`$1` reuses the first group).

### Function tests

`test "…" :`, without a page, tests functions: `verifier que double(2) vaut 4` compares a value (lists
and records too), and `verifier que withdraw(10, 30) refuse "Insufficient"` expects an error whose
message contains that text. `humalis tester` runs them with Node, without a browser, next to page tests.

```humalis
fonction withdraw avec balance (nombre) et amount (nombre) rend nombre :
    si amount est superieur a balance :
        refuser "Insufficient balance"
    rendre balance - amount

test "withdrawal" :
    verifier que withdraw(50, 20) vaut 30
    verifier que withdraw(10, 30) refuse "Insufficient balance"

page "account" :
    titre "Account"
```

### Packages

A Humalis package gathers functions and types for several projects. `humalis paquet nouveau dates-fr`
creates `paquets/dates-fr/`, with `paquet.humalis` (starting with `paquet "dates-fr" version "1.0.0"`), a
`package.json` to publish it on npm, and its guide. A project uses it with `utiliser paquet "dates-fr"`:
Humalis looks in `paquets/` next to the project, then in `node_modules/` (after `npm install dates-fr`).
`humalis tester paquets/dates-fr` runs its tests.

`utiliser paquet "dates-fr" version "1.2"` asks for a version: `1.2` accepts 1.2.0, 1.2.1…, `1` any 1.x
version, `1.2.3` only that one. `humalis compile` writes `humalis.verrou.json` next to the project: the
exact version and fingerprint of each package used. If a package changes later (another version, or its
files), Humalis says so; check it, then remove its line from the lock file to accept it.

In a package, `interne fonction …` and `interne type …` (internal) keep a name for the package: the project
that uses it cannot use that name, and the package can change it without breaking anything.

```humalis
paquet "prices" version "1.0.0"

interne fonction rounded avec p :
    rendre arrondi de (p * 100) / 100

fonction price_with_tax avec p :
    rendre rounded(p * 1,2)
```

### A value that may be missing: « ou rien »

A received or returned value that may be missing is written `ou rien` (or nothing): `(client ou rien)`,
`rend client ou rien`. A variable `= rien`, or filled by a function that `rend … ou rien`, may be missing
too. In a function, an event or a program, it is checked before one of its fields is read, otherwise the
compiler refuses: read it under `si c est different de rien :`, or leave earlier with `si c est rien :`
then `rendre`, `refuser` or `arreter`. After `envoyer requete … dans c`, `c` has its value. In the page
itself, a missing value shows as empty.

```humalis
type customer :
    name : texte
    city : texte

fonction find avec customers (liste de customers) et name (texte) rend customer ou rien :
    pour chaque c dans customers :
        si c.name est egal a name :
            rendre c
    rendre rien

fonction city_of avec c (customer ou rien) rend texte :
    si c est rien :
        rendre "unknown"
    rendre c.city
```

### Whole numbers

`(nombre entier)` and `rend nombre entier` expect a number without decimals: a position, a counter. A
decimal number written as is is refused at compile time; a computed value is checked at run time, with a
message in French. `nombre` stays the everyday number. On iPhone, iPad, Mac, Android and Windows a whole
number is a real 64-bit integer (`Int` in Swift, `Long` in Kotlin, `long` in C#): `+`, `-`, `*`,
`quotient de` and `reste de` between whole numbers stay exact well beyond 2⁵³, going past the largest
integer is an error that says so, and the integer is displayed digit for digit. `/` always gives a
decimal number. A value passed to a function is checked by the caller, with the function name in the
message. The C target stores it as an integer too; elsewhere it is a number checked to have no decimals,
exact up to 2⁵³.

### Exact decimals

Use `decimal` for amounts whose digits must be preserved exactly. This type can be used for a
variable, a parameter, a return value, or a field. In a list, write `liste de decimaux`. A number
literal placed directly in a decimal slot keeps its original digits.

```humalis
programme :
    variable prix (decimal) = 0,10
    variable total (decimal) = prix + 0,20
    afficher "{total en euros}"
    variable approche = en nombre de total
    variable exact = en decimal de 2,5
    variable copie = en decimal de (lire json (en json de exact))
```

`+`, `-`, and `*` first compute the exact result. If it exceeds **28 coefficient digits** or
**28 decimal places**, Humalis rounds to the greatest number of decimal places that fits both
limits. `/` follows the same rule with a cap of 20 decimal places. Humalis rounds the exact result
once, to the nearest value, with ties rounded away from zero. An integer part longer than 28 digits
is an error. Conversion requires a value that fits the limits after removing leading zeros and
trailing fractional zeros.

`trier` sorts decimals numerically. `somme de`, `moyenne de`, `minimum de`, and `maximum de`
return decimals, including zero for an empty list. The mean follows the division rule.

Comparisons use the exact values. To use a `nombre` and a `decimal` in the same calculation,
convert one of them with `en decimal de` or `en nombre de`. `en decimal de` also accepts text
such as `"12,50"`. Display formatting groups thousands and uses a comma as the decimal separator.
`en euros` displays two decimal places. In JSON, a decimal is a canonical string with a decimal
point, such as `"0.3"`. A slot declared as `decimal` checks and converts the result of `lire json`.
You can also use `en decimal de` to recover the exact value.

### A function for every kind: « quelque chose »

`(liste de quelque chose) rend la meme chose` (a list of something, returns the same thing) writes a
function that works for a list of anything and returns the same kind: called with a list of texts, it
returns a text. `autre chose` (something else) names a second kind.

```humalis
fonction last_of avec l (liste de quelque chose) rend la meme chose :
    rendre element (nombre de l) de l
```

### A type for every kind: « type boite de quelque chose »

A type can also leave a kind to choose: `type boite de quelque chose :`, then fields of type
`quelque chose`. Where it is used, the kind is chosen: `boite de nombres` (a box of numbers),
`liste de boites de textes`. Created with `boite avec contenu 3 et …`, the value is a box of numbers, and
the compiler refuses to give it where a box of texts is expected. `type paire de quelque chose et autre
chose :` declares two kinds, chosen in order: `paire de nombres et textes`. A generic type can have several
forms and methods: a method that `rend quelque chose` returns the chosen kind.

```humalis
type resultat de quelque chose :
    reussi avec valeur : quelque chose
    echoue avec raison : texte

fonction moitie avec n (nombre) rend resultat de nombres :
    si reste de n par 2 est egal a 0 :
        rendre reussi avec valeur n / 2
    rendre echoue avec raison "{n} est impair"

programme :
    variable r = moitie(8)
    selon r :
        cas reussi :
            afficher r.valeur + 1
        cas echoue :
            afficher r.raison
```

### Lazy sequences: « produire »

A function that `rend suite de nombres` (returns a sequence of numbers) gives its values one by one with
`produire` (produce): each value is computed only when it is asked for. `pour chaque n dans pairs(1000000)`
therefore computes only what the loop reads, and `arreter` stops the sequence. In a program,
`lignes du fichier "gros.csv"` reads a file one line at a time, even one larger than memory.

```humalis
fonction pairs avec maximum (nombre) rend suite de nombres :
    pour chaque n de 0 a maximum :
        si reste de n par 2 est egal a 0 :
            produire n

programme :
    pour chaque n dans pairs(1000000) :
        si n est superieur a 10 :
            arreter
        afficher n
```

A function that returns a sequence does not `rendre` a value: it produces each one, and stops at its last
line. Sequences work everywhere: in a program (Node and C), on the web, on iPhone/Mac (Swift), on Android
(Kotlin) and on Windows (C#). `lignes du fichier` is available in a program (Node or C).

### Parallel computation across cores: « en parallele »

Adding `en parallele` at the end of `transformer … avec f` or `filtrer … avec f` spreads the work across
all available CPU cores. The result is the exact same list, in the exact same order, as sequential execution.

```humalis
fonction est_premier avec n (nombre) rend booleen :
    si n est inferieur a 2 :
        rendre faux
    variable d = 2
    tant que d * d est inferieur ou egal a n :
        si reste de n par d est egal a 0 :
            rendre faux
        changer d par d + 1
    rendre vrai

programme :
    variable nombres = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    variable carres = transformer nombres avec (n donne n * n) en parallele
    variable grands = filtrer nombres avec est_premier en parallele
    afficher carres
    afficher grands
```

Because each chunk must stay independent, the compiler rejects any function that mutates a shared variable,
prints, sends, or waits. On the web (browser), the computation runs sequentially with a compiler warning; in
a Node program (`worker_threads`), C (`pthread`), iPhone/Mac (`DispatchQueue.concurrentPerform`), Android
(`parallelStream`), and Windows (`Parallel.For`), it runs across cores.

### Sets

A set keeps each value once: `ensemble vide`, `ensemble de [1, 2, 2]`. `ajouter x a e` does not add a
duplicate; `nombre de`, `contient`, `retirer` and `pour chaque` work as on a list. `union de a et b`,
`intersection de a et b` and `difference de a et b` return a set. In a dictionary, `retirer la cle "a" de
d` removes a key.

### The library: numbers, lists, fingerprint, base64, CSV

| Phrase | Returns |
|---|---|
| `logarithme de x`, `exponentielle de x`, `tangente de x` | natural logarithm, exponential, tangent (radians) |
| `mediane de l`, `ecart type de l` | the middle value; the population standard deviation |
| `inverse de l` | the list (or text) reversed |
| `sans doublons de l` | each value once, in order |
| `elements 2 a 4 de l` | the elements from position 2 to 4 |
| `empreinte de t` | the SHA-256 fingerprint of the text, in hexadecimal |
| `identifiant unique` | a random identifier (UUID) |
| `en base64 de t`, `depuis base64 de t` | the text in base64, and back |
| `en hexadecimal de t` | the text's UTF-8 bytes, two lowercase hexadecimal digits each (`"Aé"` → `41c3a9`) |
| `lire csv t` | one record of texts per line; the first line names the fields (« ; » or « , ») |
| `en csv de l` | the list of records as CSV, with « ; » |

### Trying a line: « humalis essayer »

`humalis essayer` opens a prompt: type a Humalis line and see the result. `2 + 3` shows 5; variables,
functions and types stay from one line to the next; a line ending with a colon opens a block, closed by
an empty line. Since each entry runs the previous ones again, what acts outside the program (writing a
file, running a command, sending a request) is tried in a file, with `humalis lancer`. `quitter` closes
the prompt.

### Contracts: « entre » and « exige que »

A number received or returned can carry its bounds: `(nombre entre -90 et 90)`,
`rend nombre entre 0 et 100`. A literal number outside the bounds is refused at compile time;
otherwise it is checked at run time, and the error states the bounds.
`exige que compte est plus grand que 0` refuses to go on when the condition does not hold, with a
message that repeats it; `essayer … si erreur` catches it.

```humalis
fonction moyenne avec total et compte (nombre entre 1 et 1000) rend nombre :
    exige que total est plus grand que 0
    rendre total / compte
```

### Matrices

A matrix is a list of rows of numbers, all the same length: `matrice [[1, 2], [3, 4]]`. A wrong
shape written as such is refused at compile time; otherwise the error comes at run time and says
why.

| Phrase | Gives |
|---|---|
| `m + n`, `m - n` | the sum, the difference (two matrices of the same size) |
| `2 * m` | each number multiplied by 2 |
| `m fois n` | the product of two matrices |
| `transposee de m` | rows become columns |
| `determinant de m` | the determinant (exact when the numbers are integers) |
| `matrice inverse de m` | the inverse; a matrix with no inverse is an error that says so |
| `identite de 3` | 1 on the diagonal, 0 elsewhere |
| `element 1, 2 de m` | row 1, column 2 |
| `produit scalaire de u et v` | the sum of pairwise products of two lists of numbers |

Floating-point matrix results (product, dot product, determinant, and inverse) are rounded to 12 significant digits, identical across all targets; integer results stay exact.

Each target uses the best permissive-license library on its platform (linked only when the program uses matrices): Accelerate on Apple and macOS C, OpenBLAS on Linux C (with a pure-C fallback), EJML on Android, Math.NET Numerics on Windows, and flat `Float64Array` buffers (with an on-demand WebAssembly hook) on the web and Node.

### Linear algebra: systems, eigenvalues and decompositions

| Phrase | Gives |
|---|---|
| `resoudre systeme m et b` | the solution `x` to `m·x = b` (`b` is a list of numbers or a matrix) |
| `valeurs propres de m` | list of `{ reelle, imaginaire }` records sorted by descending magnitude |
| `vecteurs propres de m` | `{ valeurs, vecteurs }` record (unit columns with fixed sign convention) |
| `decomposition lu de m` | `{ l, u, p }` record with `p·m = l·u` |
| `decomposition qr de m` | `{ q, r }` record with `m = q·r` |
| `decomposition cholesky de m` | lower-triangular matrix `l` (`m = l·lᵀ`, symmetric positive definite) |
| `decomposition svd de m` | `{ u, valeurs, vt }` record with `m = u·Σ·vt` |

```humalis
programme :
    variable m = matrice [[3, 2], [1, 4]]
    variable x = resoudre systeme m et [7, 9]
    variable sym = matrice [[4, 1], [1, 3]]
    variable vp = valeurs propres de sym
    variable propre = vecteurs propres de sym
    variable lu = decomposition lu de m
    variable qr = decomposition qr de sym
    variable chol = decomposition cholesky de sym
    variable svd = decomposition svd de matrice [[3, 2, 2], [2, 3, -2]]
    afficher "{joindre x avec ", "} ; {element 1, 1 de chol} ; {joindre svd.valeurs avec ", "}"
```

Numerical errors are clear and consistent across targets (non-square matrix, singular system, non-positive-definite matrix…). Computing noise is not shown: a coefficient of a solution that weighs nothing in any equation is 0, and so is an eigenvalue or singular value a trillion times smaller than the largest one. See the [linear algebra example](../exemples/calcul/algebre-lineaire.humalis).

### Fourier transform

| Phrase | Gives |
|---|---|
| `spectre de signal` | list of real spectrum amplitudes (any length `n ≥ 1`) |
| `transformee de fourier de signal` | list of `{ reelle, imaginaire, amplitude, phase }` records |
| `transformee inverse de fourier de tf` | list of numbers (reconstructed signal) |

```humalis
programme :
    variable signal = [1, 0, -1, 0, 1, 0, -1, 0]
    variable amp = spectre de signal
    variable tf = transformee de fourier de signal
    variable retour = transformee inverse de fourier de tf
    afficher "Amplitude : {element 3 de amp} ; retour : {joindre retour avec ", "}"
```

The transform runs in `O(n log n)` for all sizes (powers of two and arbitrary lengths; `vDSP` from Accelerate on Apple), matching to 12 significant digits on every target. See the [spectral analysis example](../exemples/calcul/analyse-spectrale.humalis).

### Ordinary differential equations

`resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h` integrates `y'(t) = f(t, y)` with an adaptive Dormand-Prince RK45 solver and returns a list of `{ t, y }` records sampled every `h`. Adding `methode raide` switches to an L-stable implicit SDIRK3(2) solver for stiff systems (chemical kinetics, circuits, stiff mechanics). `f` can be a named function or an anonymous function `(t et y donne …)`.

```humalis
fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :
    rendre [element 2 de y, -4 * element 1 de y - 0,5 * element 2 de y]

programme :
    variable traj = resoudre equation differentielle ressort depuis [1, 0] de 0 a 2 avec pas 1
    variable raide = resoudre equation differentielle (t et y donne [-100 * element 1 de y]) depuis [1] de 0 a 1 avec pas 0,5 methode raide
    variable fin = element (nombre de traj) de traj
    variable fin_raide = element (nombre de raide) de raide
    afficher "t={fin.t} : {element 1 de fin.y} ; raide : {element 1 de fin_raide.y}"
```

See the [damped spring and Robertson example](../exemples/calcul/simulation-ressort.humalis).

### Advanced statistics

| Phrase | Gives |
|---|---|
| `variance de l` | population variance (`ddof = 0`), matching `ecart type de l` |
| `ecart type echantillon de l` | sample standard deviation (`ddof = 1`, `n ≥ 2`) |
| `quantile q de l` | quantile of order `q` between `0` and `1` (linear interpolation) |
| `covariance de xs et ys` | sample covariance (`ddof = 1`) |
| `correlation de xs et ys` | Pearson linear correlation coefficient (`-1` to `1`) |
| `regression lineaire de xs et ys` | `{ pente, ordonnee, r2 }` record (ordinary least squares) |
| `test de student de gr1 et gr2` | `{ t, p }` record (two-sided Welch two-sample t-test) |

Units of measurement propagate automatically: `ecart type echantillon de` and `quantile` keep the list unit, `variance de` squares it, `covariance` and `regression lineaire` (`.pente` and `.ordonnee`) carry the matching compound units, while `correlation`, `.r2`, `.t` and `.p` are dimensionless.

```humalis
programme :
    variable mesures = [1,2 metres, 1,5 metres, 1,8 metres, 2,1 metres]
    variable v = variance de mesures
    variable s = ecart type echantillon de mesures
    variable med = quantile 0,5 de mesures
    variable xs = [1, 2, 3, 4]
    variable ys = [2,1, 3,9, 6,2, 8,0]
    variable cov = covariance de xs et ys
    variable corr = correlation de xs et ys
    variable reg = regression lineaire de xs et ys
    variable test = test de student de [10, 11, 10,5] et [14, 15, 14,5]
    afficher "{v} ; {s} ; {med} ; cov={cov} ; r={corr} ; pente={reg.pente} ; p={test.p}"
```

See the [statistical analysis example](../exemples/calcul/analyse-statistique.humalis).

### Linear, combinatorial, routing and scheduling optimisation

Humalis solves four families of optimisation problems locally on **Node programs** (`--cible programme`, `humalis lancer`), **native C programs** (`--cible programme --natif`), **web and desktop** (`--cible web`, `--cible linux`), **server** (`--cible serveur`), **Apple** (`--cible apple`), **Android** (`--cible android`) and **Windows** (`--cible windows`). The compiler automatically routes each block to the right engine: **HiGHS** (MIT licence, non-HiPO variant) for linear and mixed-integer models, and **Google OR-Tools** (Apache 2.0 licence) for CP-SAT constraint programming, vehicle routing and interval scheduling.

| Phrase | Meaning |
|---|---|
| `choisir x (nombre entre 0 et 100)` | bounded continuous variable (`au moins`, `au plus`, or unbounded) |
| `choisir n (nombre entier entre 0 et 50)` | bounded integer variable |
| `choisir retenu (booleen)` | yes/no decision (`vrai` or `faux`) |
| `choisir q pour chaque p dans liste (…)` | one decision per item of a list or data table (`q de p`, returned as a `liste`) |
| `choisir flux pour chaque e dans origines et chaque m dans destinations (…)` | two-dimensional decision (`flux de e, m`, returned as a `matrice`) |
| `maximiser <expr>` / `minimiser <expr>` | linear objective (optional: without it, searches for any feasible solution) |
| `contrainte <expr> est inferieur ou egal a <expr>` | linear constraint (`est superieur ou egal a`, `est egal a`, repeatable with `pour chaque`) |
| `contrainte tous differents pour chaque t dans liste : …` | all-different constraint (or `tous differents parmi [x, y, z]`) — routes to OR-Tools CP-SAT |
| `contrainte si <cond> alors <cond>` | logical implication (`et`, `ou`, `non`, comparisons) — routes to OR-Tools CP-SAT |
| `contrainte au moins k parmi […]` | cardinality (`au plus k parmi […]`, `exactement k parmi […]`) — routes to OR-Tools CP-SAT |
| `en au plus 5 secondes` | time limit in seconds (30 seconds by default) |
| `resoudre fichier modele "modele.mps"` | solves a project-relative `.lp` or `.mps` file (optional `en au plus … secondes`) |

The compiler checks linearity, unit homogeneity and bounded integer domains (in combinatorial mode) before invoking the solver and returns a record `{ statut, objectif, ecart, duree, solution }`. `statut` is `"optimal"`, `"realisable"`, `"impossible"`, `"non borne"`, or `"temps depasse"`; `objectif` is `rien` when there is no solution or no objective.

```humalis
programme :
    variable plan = optimiser :
        choisir chaises (nombre entier entre 0 et 100)
        choisir tables (nombre entier entre 0 et 100)
        maximiser 30 * chaises + 50 * tables
        contrainte chaises + 2 * tables est inferieur ou egal a 120
        contrainte 2 * chaises + tables est inferieur ou egal a 100
        en au plus 5 secondes
    si plan.statut est egal a "optimal" :
        afficher "Gain : {plan.objectif} € ({plan.solution.chaises} chaises, {plan.solution.tables} tables)"
    sinon :
        afficher "Pas de solution optimale : {plan.statut}"
```

You can make decisions for items in a data table or for pairs of items from two lists, as in a transport problem. Units of measurement (`kilogrammes`, `grammes`, `heures`…) carry over automatically to `plan.objectif` and `plan.solution`.

```humalis
type produit :
    nom : texte
    marge : nombre
    heures : nombre
    stock_max : nombre entier

programme :
    variable catalogue (tableau de produit) = lire tableau "catalogue.csv"
    variable plan = optimiser :
        choisir quantite pour chaque p dans catalogue (nombre entier entre 0 et p.stock_max)
        maximiser somme pour chaque p dans catalogue de p.marge * (quantite de p)
        contrainte somme pour chaque p dans catalogue de p.heures * (quantite de p) est inferieur ou egal a 160
        en au plus 10 secondes
    variable modele = resoudre fichier modele "modeles/production.mps" en au plus 30 secondes
    afficher "{plan.statut} ({plan.objectif}) ; fichier : {modele.statut}"
```

```csv catalogue.csv
nom;marge;heures;stock_max
Pain;4;1;60
Brioche;9;2;40
```

Whenever `tous differents`, `si … alors`, or `au moins / au plus / exactement … parmi` is used (or for a pure bounded-integer feasibility problem with no objective), `optimiser :` automatically routes to OR-Tools CP-SAT:

```humalis
programme :
    variable lignes = [1, 2, 3, 4]
    variable plan = optimiser :
        choisir col pour chaque i dans lignes (nombre entier entre 1 et 4)
        contrainte tous differents pour chaque i dans lignes : col de i
        contrainte tous differents pour chaque i dans lignes : (col de i) + i
        contrainte tous differents pour chaque i dans lignes : (col de i) - i
        en au plus 5 secondes
    afficher "{plan.statut} : {plan.solution.col}"
```

For **vehicle routing** (depot, homogeneous or heterogeneous capacities, time windows, service duration, separate duration matrix, `sans retour au depot`, `cout fixe … par vehicule`), `planifier tournees :` invokes OR-Tools Routing and returns `{ statut, distance_totale, duree, tournees }`:

```humalis
type client :
    nom : texte
    colis : nombre entier
    ouverture : nombre entier
    fermeture : nombre entier

programme :
    variable clients = [client avec nom "Boulangerie" et colis 12 et ouverture 0 et fermeture 120, client avec nom "Épicerie" et colis 8 et ouverture 60 et fermeture 240, client avec nom "Cantine" et colis 15 et ouverture 30 et fermeture 180]
    variable trajets = matrice [[0, 5, 8, 6], [5, 0, 4, 7], [8, 4, 0, 3], [6, 7, 3, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 2 avec capacite 25
        distances trajets
        demande colis
        fenetres de ouverture a fermeture
        duree de service 10
        en au plus 10 secondes
    si plan.statut est egal a "trouve" :
        afficher "Distance totale : {plan.distance_totale}"
        pour chaque t dans plan.tournees :
            afficher "Véhicule {t.vehicule} : {joindre t.etapes avec " -> "} (charge {t.charge})"
```

For **job-shop and timetable scheduling** (non-overlapping intervals per resource, `ordre … avant …` / `ordres` precedences, `indisponible … de … a …` blackouts, `minimiser duree totale` or `minimiser retards`), `planifier emploi du temps :` uses OR-Tools CP-SAT and rejects precedence cycles at compile time:

```humalis
type operation :
    nom : texte
    duree : nombre entier
    poste : texte

programme :
    variable ops = [operation avec nom "Découpe" et duree 30 et poste "scie", operation avec nom "Perçage" et duree 20 et poste "perceuse", operation avec nom "Assemblage" et duree 45 et poste "etabli", operation avec nom "Vernis" et duree 25 et poste "etabli"]
    variable horaire = planifier emploi du temps :
        taches ops avec duree duree et ressource poste
        horizon 240
        ordre "Découpe" avant "Assemblage"
        ordre "Perçage" avant "Assemblage"
        ordre "Assemblage" avant "Vernis"
        minimiser duree totale
        en au plus 10 secondes
    si horaire.statut est egal a "optimal" ou horaire.statut est egal a "realisable" :
        afficher "Durée totale : {horaire.duree_totale} min"
        pour chaque e dans horaire.etapes :
            afficher "{e.nom} ({e.ressource}) : {e.debut} à {e.fin}"
```

For **assignments** (`affecter <sources> a <cibles> :`), purely linear models (`cout`, `chaque element de … recoit …`, `interdit`, `oblige`, `minimiser cout total`) are solved with HiGHS; adding logical rules (`contrainte si … alors …`, `contrainte au plus … parmi […]`) automatically switches to OR-Tools CP-SAT:

```humalis
programme :
    variable equipe = ["Awa", "Léo", "Mina"]
    variable creneaux = ["Matin", "Midi", "Soir"]
    variable couts = matrice [[2, 5, 8], [4, 2, 6], [7, 4, 1]]
    variable rep = affecter equipe a creneaux :
        cout couts
        chaque element de equipe recoit exactement 1
        chaque element de creneaux recoit exactement 1
        interdit "Awa" sur "Soir"
        minimiser cout total
        en au plus 5 secondes
    si rep.statut est egal a "optimal" :
        pour chaque aff dans rep.affectations :
            afficher "{aff.source} -> {aff.cible} (coût {aff.cout})"
```

In a **web or desktop page** (`--cible web`, `--cible linux`), HiGHS (self-hosted WebAssembly, never from a CDN) runs inside a **Web Worker** so the UI stays clickable during the solve. OR-Tools blocks in a web page are rejected by default (`HUM-4092`) so websites do not pull tens of megabytes into the browser: move them to a **server** action, or provide a self-hosted `or-tools-wasm` folder through `HUMALIS_ORTOOLS_WASM`. On the **server** (`--cible serveur`), HiGHS runs in `worker_threads` and OR-Tools in an asynchronous child process, outside database transactions and behind a bounded concurrency queue (`HUMALIS_OPTIM_FILS`, default 2; `HUMALIS_OPTIM_FILE_MAX`, default 32; `HUMALIS_OPTIM_DELAI_MAX`, default 30 s, 10 s when `en au plus` is omitted), guarded by route permissions.

```humalis
page "planification" :
    titre "Planification"
    variable stock = 120
    variable statut = ""
    variable gain = 0
    texte "{statut} — {gain} €"
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable plan = optimiser :
            choisir chaises (nombre entier entre 0 et 100)
            choisir tables (nombre entier entre 0 et 100)
            maximiser 30 * chaises + 50 * tables
            contrainte chaises + 2 * tables est inferieur ou egal a stock
            contrainte 2 * chaises + tables est inferieur ou egal a 100
            en au plus 5 secondes
        changer statut par plan.statut
        changer gain par plan.objectif

serveur "atelier" :
    roles gerant et livreur
    donnee tournee_jour :
        statut : texte
        distance_totale : nombre
    route "tournees" :
        connecte peut lire tournee_jour
        seul gerant peut creer tournee_jour
        seul gerant peut faire "calculer" sur tournee_jour :
            calcul d = matrice [[0, 4, 8], [4, 0, 6], [8, 6, 0]]
            calcul res = planifier tournees :
                depot 1
                vehicules 1
                distances d
                en au plus 10 secondes
            changer tournee_jour.statut par res.statut
            changer tournee_jour.distance_totale par res.distance_totale
```

| Target | HiGHS 1.16.1 (MIT) | Google OR-Tools 9.15 (Apache 2.0) |
|---|---|---|
| Node CLI / `humalis lancer` | Self-hosted WebAssembly (`worker_threads`) | Native C wrapper (`humalis-ortools-cli`) |
| Native C (`--cible programme --natif`) | `libhighs.a` + `humalis-optim.h` C wrapper | `libortools` + `humalis-ortools.h` C wrapper |
| Server (`--cible serveur`) | `worker_threads` + bounded queue | Async child process + bounded queue |
| Web / Desktop (`--cible web`, `--cible linux`) | Self-hosted WebAssembly in Web Worker | Optional via `HUMALIS_ORTOOLS_WASM` (else `HUM-4092`) |
| Apple (`--cible apple`) | `Highs.xcframework` (`Task.detached`) | Rejected on mobile (`HUM-4093`: run on server) |
| Android (`--cible android`) | NDK / JNI (`Dispatchers.Default`) | Rejected on mobile (`HUM-4093`: run on server) |
| Windows (`--cible windows`) | prebuilt `humalis-optim.dll`, via P/Invoke (`Task.Run`) | prebuilt `humalis-ortools.dll`, via P/Invoke (`Task.Run`) |
| Static site (`--statique`), `carte`, `godot`, `ros2` | Rejected (`HUM-4091`) | Rejected (`HUM-4091`) |

**OR-Tools and the server's machine**: HiGHS runs anywhere as is. OR-Tools is a program built for one system: the one `humalis compile` puts in `optim/ortools/` is for the machine that compiled the project. A project compiled on a Mac and installed on a Linux server needs its own:

```sh
apt-get install g++     # Debian, Ubuntu: the C++ compiler
npm run ortools         # in the server's folder, once
```

The command downloads the official release, checks its SHA-256 digest and stores the program with its libraries in `optim/ortools/linux-x64/` (or `linux-arm64`). That folder can be copied between two machines running the same system. The image in `deploiement/Dockerfile` installs it by itself. If it is missing, the server says so at startup, and only the requests that use it answer 503. Alpine is not possible: use a glibc system such as Debian or Ubuntu.

**Security and bounds**: before invoking any solver, Humalis enforces upper bounds on variables (`HUMALIS_OPTIM_MAX_VARS`, 50,000 on server/web), constraints (`HUMALIS_OPTIM_MAX_ROWS`, 100,000), route stops (`HUMALIS_OPTIM_MAX_ARRETS`, 500), scheduled tasks (`HUMALIS_OPTIM_MAX_TACHES`, 2,000), and `.lp`/`.mps` file size (`HUMALIS_OPTIM_TAILLE_MAX_FICHIER`, 10 MB, confined to `HUMALIS_DOSSIER_MODELES` on the server, rejecting `..` and escaping symlinks).

See the complete "Bakery & Delivery" example in [exemples/optimisation/](../exemples/optimisation/LISEZMOI.md): [boulangerie-production.humalis](../exemples/optimisation/boulangerie-production.humalis), [boulangerie-tournees.humalis](../exemples/optimisation/boulangerie-tournees.humalis), [boulangerie-atelier.humalis](../exemples/optimisation/boulangerie-atelier.humalis), and [boulangerie.humalis](../exemples/optimisation/boulangerie.humalis), as well as the short examples [production.humalis](../exemples/optimisation/production.humalis), [tournees.humalis](../exemples/optimisation/tournees.humalis), and [atelier.humalis](../exemples/optimisation/atelier.humalis).

### Exact symbolic mathematics

Humalis uses **SymEngine 0.15.0** (MIT-licensed, built with `boostmp` under the Boost Software License 1.0, without GMP, FLINT or any LGPL library) plus an MIT C++ layer for integration, factoring and limits to work with exact mathematical expressions of type `formule`. Results are identical across **Node programs** (`--cible programme`, `humalis lancer`), **native C programs** (`--cible programme --natif`), **web and desktop** (`--cible web`, `--cible linux`), **server** (`--cible serveur`), **Apple** (`--cible apple`), **Android** (`--cible android`) and **Windows** (`--cible windows`). Static sites (`--cible web --statique`), microcontrollers (`carte`), Godot and ROS 2 reject symbolic computation.

| Phrase | Result |
|---|---|
| `symbole x` or `symbole x, y, t` | declares mathematical unknowns of type `formule` |
| `pi`, `constante e`, `infini` | exact symbolic constants |
| `lire formule "x^3 - 3*x + 1"` | parses a `formule` from text (`+`, `-`, `*`, `/`, `^`, parentheses, `sin`, `cos`, `tan`, `atan`, `asin`, `acos`, `exp`, `ln`/`log`, `racine`/`sqrt`, `abs`, `pi`, `e`, `I`, `infini`) |
| `en latex de f` | `texte` formatted as LaTeX |
| `en fonction de x de f` (or `en fonction de x et y de f`) | numerical function `(nombre…) -> nombre` ready for `transformer … avec`, charts and `resoudre equation differentielle` |
| `derivee de f par rapport a x` | `formule` (first derivative) |
| `derivee d'ordre n de f par rapport a x` | `formule` ($n$-th derivative, integer $1 \le n \le 20$) |
| `gradient de f par rapport a [x, y]` | `liste de formules` (partial derivatives in order) |
| `developper f` | expanded `formule` |
| `simplifier f` | simplified `formule` (rational functions, trigonometry, `exp`/`ln`) |
| `factoriser f` | factored `formule` (common factors, notable identities, polynomials over $\mathbb{Q}$) |
| `substituer x par expr dans f` (or `x par e1 et y par e2 dans f`) | `formule` after simultaneous substitution |
| `evaluer f avec x = 2` (or `avec x = 2 et y = 3`) | `nombre` (clear error if free symbols remain) |
| `valeur numerique de f` | `nombre` for a constant formula (`pi / 6`, `racine de 2`…) |
| `f est equivalente a g` (or `n'est pas equivalente a`) | `booleen` (exact algebraic and trigonometric equivalence) |
| `resoudre equation g est egal a d pour x` (optional `dans les complexes`) | `liste de formules` (real solutions by default, every root checked by substitution) |
| `resoudre equations [eq1, eq2, …] pour [x, y, …]` | `dictionnaire` of exact solutions per symbol, or `rien` if no unique solution exists |
| `primitive de f par rapport a x` | exact antiderivative verified by differentiation (clean error if no closed form, e.g. `exp(-x^2)`) |
| `integrale de f par rapport a x de debut a fin` | exact definite integral (clean error if non-elementary or divergent) |
| `serie de f par rapport a x [autour de c] a l'ordre n` | `formule` (Taylor polynomial up to order $0 \le n \le 30$, centered at `0` by default) |
| `limite de f quand x tend vers cible` (optional `par la droite`, `par la gauche`) | `formule` (exact value, `infini`, `-infini`; clean error if non-existent or oscillating) |

When an expression contains a `symbole` or a `formule`, the compiler uses exact fractions throughout the expression. The coefficient in `(1 / 3) * x` keeps its exact value as `(1/3)*x` and avoids rounding to `0,333333333333`. Likewise, `0,5 * x` becomes `(1/2)*x`. Expressions that contain only numbers are evaluated as usual.

```humalis
programme :
    symbole x, y
    variable f = (1 / 3) * puissance de x par 3 - 3 * x + 1
    variable df = derivee de f par rapport a x
    variable d2f = derivee d'ordre 2 de f par rapport a x
    variable p = developper (puissance de (x + 1) par 3)
    variable q = factoriser (puissance de x par 2 - 5 * x + 6)
    variable s = simplifier (puissance de (sinus de x) par 2 + puissance de (cosinus de x) par 2)
    variable racines = resoudre equation (puissance de x par 2 - 5 * x + 6) est egal a 0 pour x
    variable sys = resoudre equations [x + y est egal a 5, 2 * x - y est egal a 1] pour [x, y]
    variable aire = integrale de (3 * puissance de x par 2 + cosinus de x) par rapport a x de 0 a pi
    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable lim = limite de (sinus de x / x) quand x tend vers 0

    afficher "f'(x) = {df} ; factorisé : {q} ; simplifié : {s}"
    afficher "racines : {joindre racines avec ", "} ; x = {valeur de "x" dans sys}"
    afficher "aire : {aire} ; série : {dl} ; limite : {lim} ; LaTeX : {en latex de f}"
```

In a **web or desktop page** (`--cible web`, `--cible linux`), local SymEngine WebAssembly (never fetched from a CDN) runs inside a dedicated **Web Worker** so the UI stays responsive; `en fonction de x de f` compiles to a synchronous pure-JS evaluator without `eval` or `new Function`, directly usable with `transformer … avec` and charts. On the **server** (`--cible serveur`), symbolic operations run in `worker_threads` outside database transactions under a bounded queue (`HUMALIS_SYMBOLIQUE_FILS`, default 2; `HUMALIS_SYMBOLIQUE_FILE_MAX`, default 32; `HUMALIS_SYMBOLIQUE_DELAI_MAX`, default 5 s).

```humalis
page "calculatrice" :
    titre "Calculatrice symbolique"
    variable saisie = "x^3 - 3*x + 1"
    variable derivee_txt = ""
    champ saisie avec indice "Formule en x"
    texte "f'(x) = {derivee_txt}"
    bouton "Dériver"
    quand l'utilisateur clique sur "Dériver" :
        symbole x
        variable f = lire formule saisie
        variable df = derivee de f par rapport a x
        changer derivee_txt par "{df}"

serveur "labo" :
    roles chercheur
    donnee etude :
        formule_texte : texte
        derivee_texte : texte
    route "etudes" :
        connecte peut lire etude
        seul chercheur peut creer etude
        seul chercheur peut faire "deriver" sur etude :
            symbole x
            calcul f = lire formule etude.formule_texte
            calcul df = derivee de f par rapport a x
            changer etude.derivee_texte par "{df}"
```

| Target | SymEngine 0.15.0 (`boostmp`, MIT) runtime |
|---|---|
| Node program / `humalis lancer` | Local WebAssembly (`humalis-symbolique.wasm`) |
| Native C program (`--cible programme --natif`) | `libsymengine.a` + C++ wrapper `humalis-symbolique.h` |
| Server (`--cible serveur`) | WebAssembly in `worker_threads`, outside transactions, bounded queue & timeout |
| Web / Desktop (`--cible web`, `--cible linux`) | Local WebAssembly in a dedicated Web Worker (no CDN, CSP `wasm-unsafe-eval`) |
| Apple (`--cible apple`) | `HumalisSymbolique.xcframework` (`Task.detached`) |
| Android (`--cible android`) | NDK / JNI `libsymbolique_humalis.so` (`Dispatchers.Default`) |
| Windows (`--cible windows`) | prebuilt `humalis-symbolique.dll`, via P/Invoke (`Task.Run`) |
| Static site (`--statique`), `carte`, `godot`, `ros2` | Explicitly rejected at compile time |

**Security and bounds**: literal `lire formule` strings are validated at compile time; at runtime, the parser and symbolic operations enforce strict bounds on length (≤ 4,096 chars), nesting depth (≤ 64), distinct symbols (≤ 64), derivative order (≤ 20), Taylor series order (≤ 30), exponents and expansion size (fast rejection of `(x+1)^100000`, `2^(2^100)`, 1 MB inputs, 500-level nesting) as well as wall-clock timeout (terminating the worker cleanly). All runtime errors — including clean refusals outside closed forms (such as `primitive de (exponentielle de (-puissance de x par 2))`) — can be caught with `essayer … si erreur`.

See the complete "Function study and mechanics" example in [exemples/symbolique/](../exemples/symbolique/LISEZMOI.md): [etude-fonction.humalis](../exemples/symbolique/etude-fonction.humalis) and [mecanique.humalis](../exemples/symbolique/mecanique.humalis), as well as the short examples [derivees.humalis](../exemples/symbolique/derivees.humalis) and [analyse.humalis](../exemples/symbolique/analyse.humalis).

### Computing on the graphics card

The graphics card does thousands of calculations at once. `sur la carte graphique`
("on the graphics card") sends a whole operation, or a loop whose turns run at the same
time:

```humalis
fonction limite avec v (nombre) et haut (nombre) rend nombre :
    si v est superieur a haut :
        rendre haut
    rendre v

fonction avancer avec xs (liste de nombres) et vitesses (liste de nombres) et duree (nombre) rend liste de nombres :
    variable suivantes = liste de nombre de xs fois 0
    pour chaque i de 1 a nombre de xs sur la carte graphique :
        changer element i de suivantes par limite(element i de xs + element i de vitesses * duree, 1000)
    rendre suivantes

programme :
    variable xs = liste de 100000 fois 1
    variable vitesses = liste de 100000 fois 2
    variable apres = avancer(xs, vitesses, 0,5)
    variable total = somme de apres sur la carte graphique
    variable racines = transformer [1, 4, 9] avec (x donne racine de x) sur la carte graphique
    variable m = matrice [[1, 2], [3, 4]]
    variable carre = m fois m sur la carte graphique
    afficher "{total}, {joindre racines avec ", "}, {element 1, 1 de carre}"
```

- `m fois n`, `transformer … avec f` and `somme de …` take `sur la carte graphique` at
  the end; a loop takes it at the end of its range:
  `pour chaque i de 1 a n sur la carte graphique :`.
- The card computes in **single precision** (about 7 digits): WebGPU and Metal have no
  double. Without a card (server, Node program, C target, Windows, a browser without
  WebGPU, a phone without OpenGL ES 3.1), the same computation runs on the processor,
  also in single precision: results are the same to 6 digits (sine or square root may
  differ in the last digit). A sum is always added in the same order.
- What goes on the card: numbers, booleans, lists of numbers read by position
  (`element i de xs`, `nombre de xs`), variables, `si`, `pour chaque k de a a b` and
  `repeter` loops, calculations (`racine`, `puissance`, `sinus`, `reste`, `quotient`…)
  and functions of the file that only compute (without calling themselves). The
  compiler refuses the rest, with the line: a text, a record, a display, a request.
- Each turn writes only to **the cell of its turn** (`changer element i de sortie par …`)
  of a list declared before the loop, with its length. It does not change a variable
  from before the loop, and reads a list it writes only at its own cell: the turns run
  at the same time. `passer au suivant` ends the turn; `arreter` only works in a loop
  inside the turn. A read outside the list gives 0.
- The computation waits for its result, like a request: it is written in an event, a
  task, the program or a function (which then waits in turn), never in what the page
  displays.
- Where it runs: WebGPU on the web and the desktop, Metal on iPhone, iPad and Mac,
  OpenGL ES 3.1 on Android; the processor elsewhere. The [graphics card
  example](../exemples/carte-graphique.humalis) runs the Game of Life.

### A handwritten compute shader

Use `sur la carte graphique depuis` to attach files relative to the Humalis source.
Use WGSL for `web` (including desktop), Metal for `apple` and GLSL ES 3.1 for `android`.
When the platform or device cannot run the shader, the function executes its Humalis body.
A call can wait, so make it in an event, a task, a program or another function.

Every buffer contains 32-bit floats. Buffer 0 is read-only. Its first value, `p[0]`, is
the number of output elements. The following entries hold each parameter in declaration order,
using the list length for list parameters. Next come the input lists, numbered `b0`, `b1`
and so on, then the initially zeroed `sortie` buffer. Use the same binding indices in each
shader. A numeric result has one element. A list result has the length of the first list
argument. A group has 64 threads on web and Android, and up to 64 on Metal. On web and Android,
flatten the global index with `id.x + id.y * 4194240`. Metal uses the linear thread position.
Guard accesses with `i < p[0]`. The compiler checks the entry point definition (`principal`
for WGSL and Metal, `main` for GLSL), and the workgroup width in WGSL and GLSL.

```humalis
fonction ajuster avec pixels (liste de nombres) et facteur (nombre entier) rend liste de nombres sur la carte graphique depuis web "./natif/ajuster.wgsl" :
    variable sortie = liste de nombre de pixels fois 0
    pour chaque i de 1 a nombre de pixels :
        changer element i de sortie par element i de pixels * facteur
    rendre sortie

page "accueil" :
    titre "Ajuster des pixels"
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable pixels = ajuster([2, 4], 3)
        afficher "{element 1 de pixels}, {element 2 de pixels}"
```

```wgsl natif/ajuster.wgsl
@group(0) @binding(0) var<storage, read> p: array<f32>;
@group(0) @binding(1) var<storage, read_write> b0: array<f32>;
@group(0) @binding(2) var<storage, read_write> sortie: array<f32>;

@compute @workgroup_size(64)
fn principal(@builtin(global_invocation_id) id: vec3<u32>) {
    let i = id.x + id.y * 4194240u;
    if (i < u32(p[0])) {
        sortie[i] = b0[i] * p[2];
    }
}
```

### Units of measure

A number followed by its unit is a measure: `100 metres`, `1,5 kilogramme`, `30 degres`. The
compiler follows units: `distance / duree` is a speed in m/s, adding or comparing metres and
seconds is an error, and next to a measure a literal number states its unit (`d + 5 metres`).
`{d}` shows its unit; `{d en kilometres}` and `{v en kilometres par heure}` convert. Units:
metres, kilometres, centimetres, millimetres, metres cubes (cubic metres), microgrammes, grammes, kilogrammes, secondes, minutes, heures,
millisecondes, microsecondes, degres, radians, tours (turns), degres celsius, volts, millivolts,
amperes, milliamperes, ohms, watts, joules, wattheures, newtons, pascals, hectopascals, hertz,
kilohertz, megahertz, lux, octets, kilooctets (bytes, 1024 bytes) and pourcents (`65 %` works too). A
compound unit is written with `par` (per): `3000 tours par minute`, `2 metres par seconde`, `12 microgrammes par metre cube` (fine particles).
Temperature is based on the degree Celsius, and a percentage is its own kind: `{humidite}` shows
"65 %". At run time a measure is a plain number, stored in the base unit.

A unit is written after a number. For a variable, multiply: `length * 1 metre`, `slope * 1 degre`.
`sinus de`, `cosinus de` and `tangente de` take an angle (`sinus de 30 degres`); a number without a unit counts in radians.

```humalis
programme :
    variable slope = 30
    afficher "{sinus de 30 degres}, and likewise {sinus de (slope * 1 degre)}"
```

```humalis
programme :
    variable distance = 100 metres
    variable duree = 20 secondes
    variable vitesse = distance / duree
    afficher "{vitesse}, soit {vitesse en kilometres par heure}"
```

### Tasks and channels

In an event, the program or a function, `lancer tache f(x) dans t` runs `f` alongside: the rest goes
on. In an app (web, iPhone, Android, Windows), the task lives as long as the app is open, even when the
page changes. `attendre t` waits
for it to finish (its error comes back there, `essayer` catches it) and `arreter t` stops it at its
next wait. `avec relance 3 fois` restarts it after an error. The error of a task nobody waits for is
reported when the program ends; in an app, it shows as a message (web) or in the log (iPhone, Android,
Windows).

A channel passes values from one task to another: `variable m = canal`, `envoyer v dans m`,
`recevoir v depuis m`, `fermer m`. `pour chaque v dans m` receives each value until the channel is
closed. A function that waits (a channel, a task, a duration) is launched as a task, or called in an
event or the program; never in what a page displays, which is computed without waiting. A program
waiting for something that will never come says so.

```humalis
fonction compter avec m et n :
    pour chaque i de 1 a n :
        envoyer i dans m
    fermer m

programme :
    variable m = canal
    lancer tache compter(m, 3) dans t
    pour chaque v dans m :
        afficher v
    attendre t
```

---

## 14. Events

An event (`quand`, "when") says **when** to do something. It is written below
the elements it targets, and its block holds the actions.

```humalis
page "home" :
    titre "Welcome"
    image "product.png" avec description "The product"
    bouton "Start"
    quand la page se charge :
        afficher "Ready"
    quand l'utilisateur clique sur "Start" :
        afficher "Here we go"
    quand l'utilisateur survole "product.png" :
        afficher "Product preview"
```

| Event | When |
|---|---|
| `quand la page se charge :` | when the page opens |
| `quand l'utilisateur clique sur "…" :` | on click (or tap) |
| `quand l'utilisateur survole "…" :` | on mouse hover |
| `quand le formulaire "…" est soumis :` | when a valid form is sent |
| `quand l'utilisateur ecrit dans "…" :` | on every keystroke |
| `quand l'utilisateur arrete d'ecrire dans "…" :` | after a pause in typing |
| `quand l'utilisateur change "…" :` | when the person ticks a box, picks from a list, gives a date or a time |
| `quand l'utilisateur colle un fichier dans "…" dans file :` | when a picture or a file is pasted into a field |
| `quand l'utilisateur appuie sur "controle+k" :` | on a keyboard shortcut |
| `quand l'utilisateur arrive en bas de "…" :` | at the bottom of a list (infinite scroll) |
| `quand l'utilisateur glisse vers la gauche sur "…" :` | on a finger (or mouse) swipe over a named block: gauche, droite, haut or bas |

A box, a choice, a list, a date or a time acts as soon as the person changes it; `champ "…"` already has its
new value:

```humalis
page "settings" :
    variable level = "easy"
    titre "Settings"
    liste deroulante "Level" parmi ["Easy" valeur "easy", "Hard" valeur "hard"]
    quand l'utilisateur change "Level" :
        changer level par champ "Level"
    texte "Level: {level}"
```

Inside a loop, an event targets the element of **its own** turn:

```humalis
page "products" :
    variable products = ["Book", "Pen"]
    titre "Products"
    pour chaque name dans products :
        texte name
        bouton "Buy"
        quand l'utilisateur clique sur "Buy" :
            afficher "You bought {name}"
```

---

## 15. Actions

Actions are written inside an event.

| Action | Effect |
|---|---|
| `afficher "…"` | shows a message |
| `afficher erreur "…"` | shows an error message |
| `montrer "name"`, `cacher "name"` | shows or hides an element |
| `changer x par …` | changes a variable |
| `changer x par champ "Label"` | reads a field's current value into a variable |
| `vider champ "Label"` | empties the field, after sending it for example |
| `remplir champ "Label" avec …` | writes a value into the field |
| `changer texte de "name" par "…"` | changes an element's text |
| `ajouter … à list`, `retirer … de list` | changes a list |
| `ajouter champ "Label" à list` | adds a field's current value to a list |
| `rediriger vers "page"` | goes to a page |
| `revenir vers "page"` | goes back, or to that page |
| `envoyer requete vers "…"` | calls a server (see [the server](#22-connecting-pages-to-the-server)) |
| `copier …`, `partager …` | copies to the clipboard, shares |

```humalis
page "product" :
    titre "Product"
    texte "A book." avec nom "description"
    bouton "See more"
    bouton "Order"
    quand l'utilisateur clique sur "See more" :
        changer texte de "description" par "A 200-page illustrated book."
    quand l'utilisateur clique sur "Order" :
        rediriger vers "thanks"

page "thanks" :
    titre "Thank you!"
```

Inside an action, `champ "Label"` reads what the person entered when they click. A number field yields a number, a checkbox yields true or false, and other fields yield text. Use the base language label even when the field has a translation.

```humalis
page "tasks" :
    variable tasks = ["Buy bread"]
    variable latest = ""
    champ "New task"
    bouton "Add"
    quand l'utilisateur clique sur "Add" :
        ajouter champ "New task" à tasks
        changer latest par champ "New task"
    texte "Latest added: {latest}"
    pour chaque task dans tasks :
        texte task
```

`remplir champ "Label" avec …` (fill field) writes a value into a field,
converted like `avec valeur` (a number, a `YYYY-MM-DD` date, `vrai` or `faux` for
a checkbox). The person is not typing: `quand l'utilisateur ecrit dans`,
`arrete d'ecrire dans` and `change` do not fire.

```humalis
page "delivery" :
    variable usual = "12 Lilac Street, Lyon"
    titre "Delivery"
    formulaire "delivery" :
        champ "Address" avec obligatoire
        bouton "Confirm"
    bouton "My usual address"
    quand l'utilisateur clique sur "My usual address" :
        remplir champ "Address" avec usual
    quand le formulaire "delivery" est soumis :
        afficher reussite "Address saved"
```

---

## 16. Messages, dialogs and questions

### Messages

```humalis
page "account" :
    variable cart = ["Book"]
    titre "Account"
    bouton "Save"
    bouton "Remove"
    quand l'utilisateur clique sur "Save" :
        afficher reussite "Saved"
        afficher avertissement "Remember to check your email" pendant 10 secondes
    quand l'utilisateur clique sur "Remove" :
        retirer "Book" de cart
        afficher reussite "Book removed" avec action "Undo" :
            ajouter "Book" a cart
```

The kinds: `afficher`, `afficher reussite` (success), `afficher avertissement`
(warning), `afficher erreur` (error). `pendant 10 secondes` sets how long it
stays; `sans disparaitre` keeps it on screen; `avec action "…" :` adds a
button.

An error stays 8 seconds. Humalis also shows some by itself, for example when a
read fails: « Le serveur n'a pas répondu. Réessayez dans un instant. » To change
how long all the site's errors stay, write `erreurs pendant 5 secondes` in the
[`site :` block](#29-publishing-a-site).

On the website and on iPhone, iPad and Mac, the same message asked for again
while it is on screen (same text, same kind) does not stack: its timer starts
over, it shakes, and screen readers announce it again. On the website it carries
the `humalis-message-repete` class for one second, which CSS can animate its own
way; the default shake does not move for people who ask for less motion.

### Dialogs

```humalis
page "help" :
    titre "Help"
    bouton "Open help"
    quand l'utilisateur clique sur "Open help" :
        montrer "Shortcuts"
    fenetre "Shortcuts" avec description "Useful keys" :
        texte "Ctrl+K opens this help."
        bouton "Got it"
        quand l'utilisateur clique sur "Got it" :
            cacher "Shortcuts"
```

`fenetre` is a dialog window.

`quand la fenetre "…" se ferme :` acts after each closing of the window, however it
happens: its button, the cross, Escape, a tap outside the window, or `cacher`. Never on
opening. Useful to clear from the page what should be seen only once, such as a new token:

```humalis
page "keys" :
    variable jeton = ""
    titre "Keys"
    bouton "Create a key"
    quand l'utilisateur clique sur "Create a key" :
        changer jeton par "hm_7f3a9c"
        montrer "New key"
    fenetre "New key" avec description "Copy it now: it will not be shown again." :
        texte "{jeton}"
    quand la fenetre "New key" se ferme :
        changer jeton par ""
```

Web, iPhone, iPad, Mac, Android and Windows; the static site refuses the event.

### Asking a question

```humalis
page "cart" :
    variable cart = ["Book", "Pen"]
    titre "Cart"
    pour chaque p dans cart :
        texte p
        bouton "Remove {p}" avec nom "remove"
        quand l'utilisateur clique sur "remove" :
            confirmer "Remove {p} from the cart?" avec oui "Remove" et non "Keep" :
                retirer p de cart
            sinon :
                afficher "Nothing was removed"
```

`confirmer` asks a yes (`oui`) / no (`non`) question.

---

## 17. Interactions

### Copying and sharing

```humalis
page "promo" :
    variable code = "WELCOME10"
    titre "Your promo code"
    texte code
    bouton "Copy the code"
    bouton "Share"
    quand l'utilisateur clique sur "Copy the code" :
        copier code avec message "Code copied"
    quand l'utilisateur clique sur "Share" :
        partager "Come and see the shop" avec titre "The shop" avec lien vers "promo"
```

### Printing the page

`imprimer la page` (print the page) opens the system's print window with the whole
page on screen: the person chooses a printer, or saves it as a PDF. The sentence needs
a gesture, like `copier` and `partager`.

```humalis
page "report" dessinee pour 900 par 700 :
    titre "School report"
    texte "Mathematics: 17"
    bouton "Print" avec style "on-screen"
    quand l'utilisateur clique sur "Print" :
        imprimer la page
```

The sheet follows the `@media print` rules of your CSS, on the web and in the apps:
`@media print{.on-screen{display:none}}` removes the button, `break-before: page`
starts a new sheet, `break-inside: avoid` keeps a block whole. A table row is never cut
between two sheets.

On iPhone, iPad, Mac, Android and Windows, the page must be a `dessinee pour` page; the
compiler refuses the sentence in any other and says what to write. ⌘P on Mac and Ctrl+P
on Windows print the page too. On Mac, iPhone and iPad, the text of the PDF is a sharp
image: it cannot be copied.

### Timers

```humalis
page "timer" :
    variable seconds = 0
    variable running = vrai
    variable stopped = faux
    titre "Timer"
    texte "Open for {seconds} seconds"
    toutes les 1 seconde tant que running est vrai :
        changer seconds par seconds + 1
    bouton "Stop"
    quand l'utilisateur clique sur "Stop" :
        changer running par faux
        changer stopped par vrai
        apres 2 secondes :
            changer stopped par faux
    si stopped est vrai :
        texte "Stopped!"
```

`toutes les 1 seconde tant que …` (every second while …), `apres 2 secondes`
(after 2 seconds). A timer stops when you leave the page, and pauses while the
tab is hidden.

### Shortcuts and search as you type

```humalis
page "search" :
    variable results = []
    titre "Search"
    champ "search" avec indice "Find a book" et raccourci "/"
    quand l'utilisateur arrete d'ecrire dans "search" :
        envoyer requete vers "/search" avec le champ "search" dans results
    calcul found = nombre de results
    texte "{found} results" avec annonce
    pour chaque r dans results :
        texte r
    bouton "Help" avec raccourci "controle+k"
    quand l'utilisateur clique sur "Help" :
        afficher "Type / to search"
```

`raccourci` is a keyboard shortcut (`controle` = Ctrl, `maj` = Shift).
`avec annonce` makes screen readers read the text when it changes.

A shortcut is written with `controle`, `maj` (Shift) or `alt`, then a key: a letter, a
digit, `/`, `?`, `\\`, `plus`, `moins` (minus), `entree` (Enter), `echap` (Escape), `espace`
(space), `tab`, `suppr` (Delete), `retour` (Backspace), `haut`, `bas`, `gauche`, `droite`
(arrows), `debut` (Home), `fin` (End), or `f1` to `f12`.

- `controle` is the Command key (⌘) on a Mac and an iPad, and Ctrl elsewhere: the same line
  works everywhere.
- The backslash is written twice, as in any quoted text: `raccourci "controle+\\"`. On a
  keyboard without a key of its own for it, the key in its place is used.
- A sign follows the person's keyboard: `?` works with or without Shift.

On a computer, every application zooms in and out like a site in a browser, with nothing to write: ⌘ + ,
⌘ − and ⌘ 0 on a Mac (also in the View menu); Ctrl + `+`, Ctrl + `-` and Ctrl + `0` elsewhere, or Ctrl
and the wheel on Windows. From 50% to 200%; the choice is kept from one opening to the next. Zoomed in,
the page has less room: it takes its narrow-screen rules. A shortcut your program puts on these keys
comes first.

### Infinite scroll

```humalis
page "catalogue" :
    variable products = []
    variable more = []
    variable page_number = 1
    variable some_left = vrai
    titre "Catalogue"
    section avec nom "list" :
        pour chaque p dans products :
            texte p
    quand l'utilisateur arrive en bas de "list" tant que some_left est vrai avec bouton "See more" :
        envoyer requete vers "/products" avec page_number dans more
        pour chaque n dans more :
            ajouter n a products
        changer page_number par page_number + 1
        si more est vide :
            changer some_left par faux
```

The "See more" button stays available for people who use the keyboard.

### Reading a long list in chunks

With the server of your file, a long list is read in chunks: `par 20` reads
only the first 20 records, `charger la suite de products` reads the next ones
and adds them, and `products a une suite` tells whether some are left.

```humalis
serveur "shop" :
    donnee product :
        name : texte
        price : nombre
    route "products" :
        tout le monde peut lire product
        seul admin peut creer product
        seul admin peut modifier product
        seul admin peut supprimer product

page "catalogue" :
    variable products = []
    titre "Catalogue"
    section avec nom "list" :
        pour chaque p dans products :
            texte p.name
    si products n'a pas de suite :
        texte "You have seen everything."
    quand la page se charge :
        envoyer requete vers "products" par 20 dans products
    quand l'utilisateur arrive en bas de "list" tant que products a une suite avec bouton "See more" :
        charger la suite de products
```

- A chunk holds 1 to 500 records. Records come from the oldest to the newest,
  always in the same order.
- `charger la suite de products` can be written in any event of the same page:
  the bottom of a list, a "See more" button, a timer.
- Two requests at once never add the same records twice. If the read fails,
  nothing is added, the reason is shown, and the next chunk can be asked again.
- To go back to the start (after a search, a sort), write the first sentence
  again in the event: the list goes back to its first 20 records.
- Each person only receives the records they may read: the chunk is cut after
  the access rules.
- `par 20` does not go with `en direct`: keep `en direct` for a short list. A
  source (someone else's API) is read with its own parameters, `filtrant par …`,
  as in the infinite scroll example. These names are the API's own:
  `filtrant par page = 2 et date = jour` is written as is, even when the name
  is a word of the language.

---

## 18. Forms

A form (`formulaire`) groups fields and a button. `obligatoire` fields,
`minimum` and `maximum` are checked **before** sending, with a clear message
under the faulty field.

```humalis
page "contact" :
    titre "Write to us"
    formulaire "message" :
        champ "Name" avec obligatoire
        champ email "Email" avec obligatoire
        champ texte long "Message"
        bouton "Send"
    quand le formulaire "message" est soumis :
        si champ "Message" est vide :
            afficher erreur "Please write your message"
        sinon :
            afficher reussite "Message sent"
```

Read a field's value with `champ "Name"` (or `le champ "Name"`).

Only the fields on screen are checked. A field written inside a `si` whose condition is false, or in a
hidden block, is empty when the form is sent. If it comes back, it is checked again.

### A field's starting value

`avec valeur` fills a field as soon as the page opens: with a variable, a text,
or a field of a record.

```humalis
page "profile" :
    variable name = "Camille"
    variable product = fiche avec price 12
    variable subscribed = vrai
    titre "My profile"
    formulaire "profile" :
        champ "Name" avec valeur name
        champ "City" avec valeur "Lyon"
        champ "Price" avec valeur product.price
        case a cocher "Newsletter" avec valeur subscribed
        bouton "Save"
    quand le formulaire "profile" est soumis :
        changer name par champ "Name"
        afficher reussite "Profile saved"
```

What the person types next is the field's value, read as usual with
`champ "Name"`. As long as they have not changed the field, it follows its
starting value: if `name` arrives later, after reading the server for example,
the field fills in. Once they have typed in it, what they typed stays. After the
form is sent, the field goes back to its starting value instead of being
emptied.

An event can store what is typed in the same variable
(`changer draft par champ "Message"`). The field and the variable then stay equal, and the field
still follows it: `changer draft par ""` empties it once the message is sent.

The value follows the kind of field: a number is written as is, a date as
`YYYY-MM-DD`, and a checkbox expects `vrai` or `faux`. A field inside
`pour chaque` takes no starting value.

### One field per row

A field written in `pour chaque` has one value per row: ticking a box only ticks its
own. The events of the loop read the row where the person acted.

```humalis
page "shopping" :
    variable items = ["Bread", "Milk"]
    variable saved = ""
    titre "Shopping"
    pour chaque i dans items :
        case a cocher "Bought"
        champ "Remark"
        si champ "Bought" est vrai :
            texte "{i}: done"
        bouton "Keep"
        quand l'utilisateur clique sur "Keep" :
            changer saved par "{i}: {champ "Remark"}"
    texte saved
```

What the person typed follows its row when the list changes: an added row starts empty,
a removed row only takes its own. A record you change keeps its row; another text or
another number is another row, whose content starts afresh. Outside the loop, nothing says
which row is meant: the
compiler asks you to read the field in the loop, or to keep its value in a variable. For
a form, put the whole form in the loop.

### The anti-bot check

A form open to everyone (contact, issue report, newsletter sign-up) also gets
submissions from bots. `verification humaine` (human check), inside the form,
shows an anti-bot check. The program names no service: whoever deploys picks
the provider.

```humalis
source "contact" :
    adresse "https://api.exemple.fr"
    erreur dans "erreur"
    donnee message :
        texte : texte
        jeton : texte
    route "messages" :
        creer un message

page "contact" :
    titre "Write to us"
    formulaire "message" :
        champ texte long "Message" avec obligatoire
        verification humaine
        bouton "Send"
    quand le formulaire "message" est soumis :
        essayer :
            envoyer requete vers "messages" de la source "contact" avec texte = champ "Message" et jeton = verification humaine
            afficher reussite "Message sent"
        si erreur :
            afficher erreur "Sending failed: {raison}"
```

- Until the check is done, the form is not sent: a message says so.
- In an action, `verification humaine` gives the token to send. After each
  submission, successful or not, the check is reset: a token is used once.
- The check follows the page language. A page has only one.
- The check carries its state, for the site's CSS: `data-etat="faite"` (done)
  once passed, removed when the token expires and after each submission;
  `data-etat="indisponible"` (unavailable) if the provider's script could not
  load. `.humalis-verification[data-etat="faite"] { display: none; }` hides it
  once done: it comes back by itself when it must be done again.

The provider is set at compile time, in the command's environment:

```
HUMALIS_VERIFICATION_SCRIPT=https://…   # the address of the provider's script
HUMALIS_VERIFICATION_CLE=…              # its public key
HUMALIS_VERIFICATION_OBJET=…            # the name of the object its script sets on the page
HUMALIS_VERIFICATION_ORIGINES=          # optional: other script origins it loads
```

Humalis uses the interface the main providers share: on the object their script
sets on the page, `render(element, { sitekey, callback })` and `reset`. The
provider's documentation gives that object's name; write it as a plain name
(letters, digits, `_` and `$`), without dots or brackets. The first three
settings go together. The
content policy (`_headers`) accepts the provider's script only on the pages that
have the check. Each provider gives test keys that always pass, for trying it
locally. Without settings, compilation warns, and the check says the form cannot
be sent. On the static site, a page that redraws (after a click) asks for the
check again.

Towards a Humalis server, the create rule asks for it, and the server checks the
token with the Astratra security pack:

```humalis
serveur "home" :
    donnee message :
        texte : texte
    route "messages" :
        tout le monde peut creer message avec verification humaine
        tout le monde peut lire message
        seul admin peut modifier message

page "contact" :
    titre "Write to us"
    formulaire "message" :
        champ texte long "texte" avec obligatoire
        verification humaine
        bouton "Send"
    quand le formulaire "message" est soumis :
        envoyer requete vers "messages" avec champ "texte"
        afficher reussite "Message sent"
```

- The page attaches the token itself (`x-human-token` header): you do not write
  it in the request. A page that sends to this route without the check is
  refused at compile time.
- The server checks the provider's answer, the site name, the token's age, and
  that it is used once. It is set in its `.env`: `HUMALIS_VERIFICATION_ADRESSE`
  (the provider's verification address), `HUMALIS_VERIFICATION_SECRET` and
  `HUMALIS_VERIFICATION_DOMAINES` (your site names, comma-separated). Without all
  three, these creations are refused.
- A token sent in a field to a route that does not check it: compilation warns,
  with the line.
- Each server instance keeps the tokens it has seen: with several instances, one
  token could be used once on each.
- The check does not exist on Apple, Android, Windows or the desktop app: it is a
  website's check.

---

## 19. Sharing and keeping values

### One variable for every page

A variable written at the top of the file with `partagee` (shared) is the same
on every page:

```humalis
variable cart = [] avec partagee

page "shop" :
    calcul item_count = nombre de cart
    titre "Shop"
    texte "Items: {item_count}"
    bouton "Add a book"
    quand l'utilisateur clique sur "Add a book" :
        ajouter "Book" à cart
    lien "See the cart" vers "cart_page"

page "cart_page" :
    titre "Your cart"
    pour chaque name dans cart :
        texte name
    lien "Back" vers "shop"
```

A shared variable filled by a request (`envoyer requete … dans profil`) goes
back to its starting value when the session ends: sign-out, expiry, account
deletion or a change of account, in memory as on the device. Nothing private
stays on the sign-in screen. The other shared variables (a draft, a search) start
over then too, except those written `memorisee`: a chosen theme stays. A `memorisee en secret`
value leaves with the person: their secret does not wait for the next one. Signing in
clears nothing: what a visitor chose before entering is still there afterwards.

### Keeping a value for next time

`memorisee` (remembered) keeps the value on the person's device, even after
they close the site:

```humalis
variable cart = [] avec partagee et memorisee

page "shop" :
    variable visits = 0 avec memorisee
    titre "Shop"
    texte "You came {visits} times."
    bouton "Count my visit"
    quand l'utilisateur clique sur "Count my visit" :
        changer visits par visits + 1
```

In the Apple, Android, Windows and desktop apps, `memorisee en secret` stores the value in the
device's encrypted vault (the Keychain on a Mac, for example).

### Two versions of a page: experiments

An experiment shows one variant to some people and another to the others, then counts which one
works best. Each person always lands on the same variant:

```humalis
experience "connexion" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %

serveur "app" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note

page "connexion" :
    selon l'experience "connexion" :
        cas "nuit" :
            titre "Welcome back"
        cas "rouge" :
            titre "Good to see you"
    si l'experience "connexion" est "nuit" :
        texte "Good evening"
    formulaire "acces" :
        champ email "Email address" avec obligatoire
        champ mot de passe "Password" avec obligatoire
        bouton "Sign in"
    quand le formulaire "acces" est soumis :
        se connecter avec champ "Email address" et champ "Password"
        compter la reussite de l'experience "connexion"
```

- `experience "connexion" entre "nuit" et "rouge"` splits evenly, on a single line.
- The weights add up to 100 %. The first variant is the default.
- `l'experience "connexion"` is the name of the variant: `selon … : cas "…" :` and `si … est "…"` read it like
  any other value, in a page or in an action.
- The variant is drawn on the device, with the same calculation as the `@astratra/flags` pack (on the web, the pack
  itself). The page shows at once, even offline, and never switches variant in front of the person.
- A random anonymous key is kept on the device. The person keeps their variant when they sign in.
- The first time a person sees the variant, the view is counted; `compter la reussite` counts the success. Each
  person counts once for each.
- Measurements go to the project's server. With neither server nor source, nothing is sent.
- An admin reads the results at `GET /api/experiences/resultats`: for each variant, the people who saw it, those who
  succeeded after seeing it, the rate, and the 95 % confidence interval (`bas`, `haut`). As long as two variants'
  intervals overlap, the difference is not settled yet.

To end the test, `gagnante "nuit"` in the block: everyone sees that variant, with no other change, and nothing is
counted any more.

```humalis
experience "connexion" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %
    gagnante "nuit"

page "connexion" :
    selon l'experience "connexion" :
        cas "nuit" :
            titre "Welcome back"
        cas "rouge" :
            titre "Good to see you"
```

With an API written elsewhere, `depuis la source` hands it the weights and the measurements:

```humalis
source "comptes" :
    adresse "https://api.example.com"
    donnee profil :
        nom : texte
    route "profil" :
        lire un profil dans "profil"

experience "connexion" depuis la source "comptes" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %

page "connexion" :
    si l'experience "connexion" est "rouge" :
        titre "Good to see you"
    sinon :
        titre "Welcome back"
```

- The source serves its rules at `GET experiences/regles`, in the `@astratra/flags` format
  (`{ "flags": { "connexion": { "type": "string", "variants": [{ "name": "nuit", "value": "nuit", "weight": 70 }, …] } } }`).
  Weights change without republishing: the app keeps the last valid copy and uses it at the next launch. The written
  weights apply until a copy arrives.
- Measurements are sent as `POST experiences/mesures`:
  `{ "experience": "connexion", "variante": "nuit", "cle": "…", "evenement": "affichage" }` (or `"reussite"`).
- A source with a secret token does not fit: its calls go through the server, which only opens its declared routes.

The project's server recomputes the variant of each measurement itself, and the measurement route goes through the
security pack's rate limiter. A measurement stays anonymous: someone who invents keys can skew it, and the limiter
slows that down without preventing it. An experiment protects nothing: never hide behind it what a person must not
see. Depending on the country, keeping a key on the device for measurement may require the person's consent: whoever
publishes has to check.

The static site (`--statique`) and the command-line program draw the variant without sending measurements.

---

## 20. Navigation

### Links and parameters

```humalis
page "catalogue" :
    titre "Catalogue"
    lien "See the book" vers "product" avec id "book-1"
    lien "Our desserts" vers "menu#desserts"
    lien "Follow us" vers "https://example.com" avec nouvel onglet

page "product" avec parametre id :
    titre "Product"
    texte "Product {id}"
    bouton "Back"
    quand l'utilisateur clique sur "Back" :
        revenir vers "catalogue"

page "menu" :
    titre "The menu"
    section "Desserts" avec ancre "desserts" :
        texte "Apple pie"
```

`avec parametre id` gives a page a parameter in its address; `ancre` (anchor)
names a place in a page; `nouvel onglet` opens a new tab.

An external address can contain `{…}`: after the `?`, each value is encoded,
so that an "&", a "#" or a space does not break the address. `rediriger vers`
does the same.

```humalis
page "cart" :
    variable message = "Hello, I am ordering a shirt"
    titre "Cart"
    lien "Order on WhatsApp" vers "https://wa.me/243000000000?text={message}" avec nouvel onglet
```

The whole address can come from a variable: `lien "Site" vers "{address}"`. Only
addresses in `https:`, `http:`, `mailto:`, `tel:` or starting with `/` are
followed. Web and desktop can do it; mobile and static sites still refuse an
external link.

`{saut de ligne}` writes a line break in a text, and `%0A` in an address:
`texte "Hello{saut de ligne}Thanks"`.

On iPhone, iPad, Mac and Android, a link to an item's detail (with values:
`vers "produit" avec id "livre-1"`) opens the page on top: the system back button
returns. A link without values to a page reached by a navigation present on several
pages (a component called by several pages, the header, the footer, a `menu`)
replaces the open page: moving from one entry to another through the bottom bar does
not grow the stack, and no back arrow appears. The website and Windows keep their
history, like a browser.

### Address filters

A filter (`filtre`) is an optional value in the address
(`/catalogue?category=dresses`):

```humalis
page "catalogue" avec filtre category :
    titre "Catalogue"
    menu :
        lien "All" vers "catalogue"
        lien "Dresses" vers "catalogue" avec category "dresses"
    si category est rien :
        texte "All categories"
    sinon :
        texte "Category: {category}"
```

A link to the same page with another filter is a navigation: `quand la page se charge`
runs again, as with the history arrows. `changer category par …` changes the filter
without reloading the page.

### Sub-pages

```humalis
page "space" :
    titre "My space"
    menu :
        lien "Profile" vers "profile"
        lien "Settings" vers "settings"
    sous page

page "profile" dans "space" :
    texte "Your profile"

page "settings" dans "space" :
    texte "Your settings"
```

`page "profile" dans "space"` puts a page inside another; `sous page` marks
where the sub-page appears, below the shared menu.

### A chosen address, a restricted page, the not-found page

```humalis
serveur "shop" :
    donnee order :
        number : texte
    route "orders" :
        connecte peut lire order

page "home" :
    titre "Home"
    lien "My orders" vers "orders"

page "orders" a l'adresse "/account/orders" reservee a connecte sinon vers "login" :
    titre "My orders"

page "login" :
    titre "Log in"
    formulaire "login" :
        champ email "email" avec obligatoire
        champ mot de passe "password" avec obligatoire
        bouton "Log in"
    quand le formulaire "login" est soumis :
        se connecter avec champ "email" et champ "password"
        continuer vers "home"

page "introuvable" :
    titre "This page does not exist"
    lien "Back to home" vers "home"
```

- `a l'adresse "/…"` chooses the page's address.
- `reservee a connecte` (or `reservee a admin`) closes it to visitors, who are
  sent to the login page (`sinon vers`). The page and its components read nothing
  before it is known who is there. After logging in, `continuer vers`
  takes them back to the page they wanted.
- A page named `introuvable` ("not found") replaces the 404 page.

---

## 21. The server

A `serveur` block describes the application's data and **who is allowed to do
what**. Humalis generates a real Node server from it, with login, sessions and
the security of the Astratra packs.

```humalis
serveur "library" :
    donnee book :
        title : texte
        pages : nombre
        available : booleen
        published : date
        authors : liste de texte
    donnee review :
        rating : nombre
        comment : texte
    route "books" :
        tout le monde peut lire book
        seul admin peut modifier book
    route "reviews" :
        tout le monde peut lire review
        connecte peut creer review
        seul admin peut supprimer review
```

- `donnee` describes a kind of data and its fields: `texte` (text), `nombre`
  (number), `booleen` (boolean), `date`, `liste de …` (list of …), and also
  `image` and `fichier` (file, see part 25).
- `route` gives an address (`/api/books`) and its rules.
- Who: `tout le monde` (everyone), `connecte` (logged-in users), `seul admin`
  (admins only); actions: `lire` (read), `creer` (create), `modifier`
  (update), `supprimer` (delete). `modifier` alone covers create, update and
  delete.
- An action without a rule is **refused to everyone**. Humalis warns when no
  one can reach a piece of data.

#### Your own roles

`admin` and `connecte` are not enough for a school or a company. Declare your roles
in the server, then use them everywhere:

```humalis
serveur "ecole" :
    roles directeur, enseignant et parent
    donnee note :
        nom : texte
    route "notes" :
        seuls directeur et enseignant peuvent lire note
        seul directeur peut modifier note

page "notes" reservee a directeur et enseignant sinon vers "accueil" :
    titre "Notes"
    si utilisateur est directeur :
        texte "Bonjour la direction"

page "accueil" :
    titre "Ecole"
```

- `roles …` names the allowed roles. A misspelled role elsewhere is a compile error
  that names what to fix.
- The server checks the role on every request: a visitor gets 401, an account without
  the right role gets 403. Hiding a button in the page protects nothing; the route's
  rule does.
- An `admin` always passes.
- `inviter … comme directeur` creates an account with that role.
- The role is stored in the session: if it changes, it counts at the next login, or at once
  with `changer role` (below). `personne ne peut supprimer livre` (nobody can
  delete) closes an action that `modifier` would open.

#### Separating data by group or by account

`par` separates records: each group, or each account, only sees its own. The group name
comes from your own business: `boutique`, `equipe`, `agence`…

```humalis
serveur "commerce" :
    roles gerant et vendeur
    donnee commande par boutique :
        total : nombre
    donnee note par compte :
        texte : texte
    route "commandes" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
    route "notes" :
        connecte peut lire note
        connecte peut creer note
```

- A new record takes the person's group; nobody can pick it by sending it.
- A record from another group answers "not found" (404), as if it did not exist.
- An `admin` sees every group, and names the group when creating a record.
- `inviter champ "Adresse" comme vendeur dans boutique b` puts a new account in a group.
  A member who invites brings the person into their own group.
  `seul gerant peut creer comptes` says who may invite.
- An `en direct` page is only told about changes in its own group.

#### A role in each group

The same person can run one shop and be only a seller in another. `dans chaque` (in each) gives the
role group by group, and `selon` (according to) names the data that says who is where:

```humalis
serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    donnee commande par boutique :
        total : nombre
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut modifier membre
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        ses membres peuvent lire commande
        seul gerant peut modifier commande
```

- The server reads the role again on every request: a role taken away stops working at the next one.
- A shop the person does not belong to answers "not found" (404), like a shop that does not exist.
  In their own shop, without the right role, they get 403.
- `ses membres` (its members) covers every role of the shop.
- Whoever creates a shop becomes its first named role, here `gerant`, in the same transaction.
- A shop always keeps at least one `gerant`: the last one can neither leave nor change role.
- With no shop in the address, a list gathers the person's shops; to create, they name the shop if
  they have several.
- An `admin` of the server does not enter a shop they are not a member of.
- A page does not know which shop is meant: it displays according to the server's answer, and the
  server is what protects.

#### A database that already exists

An application already in service has its tables. `dans la table` (in the table) and
`dans la colonne` (in the column) say where Humalis reads and writes; it never creates, changes or
deletes those tables or their columns.

```humalis
serveur "commerce" :
    roles gerant
    donnee boutique dans la table "shops" :
        nom : texte dans la colonne "name"
        creeLe : date dans la colonne "created_at" au depart maintenant
    donnee commande par boutique dans la table "public.orders" :
        identifiant dans la colonne "order_id"
        boutique : boutique dans la colonne "shop_id"
        total : nombre
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
```

- Without `dans la colonne`, a field uses the column of its own name. The identifier is `id`, or
  `identifiant dans la colonne "…"`: a uuid, an integer numbered by the database, or a text. For a
  composite key: `identifiant dans les colonnes "shop_id" et "account_id"` (each column must be
  `NOT NULL` and unique together; the record id joins `encodeURIComponent` values with `|`, and a
  malformed id is treated as not found without querying the database).
- `boutique : boutique` stores the identifier of a record; with `par boutique`, it is the group.
- One row per shop (a subscription, settings): the same column is both the identifier and a field,
  `identifiant dans la colonne "shop_id"` then `boutique : boutique dans la colonne "shop_id"`.
  That field is written on creation and never changes. A shop cannot have two rows.
- `au depart maintenant` writes the moment of creation. No request changes it afterwards, not even an
  admin's; an action or a task of the server can.
- When accounts and sessions already exist in the same database, the environment variables
  documented in `LISEZMOI.md` (`HUMALIS_CHAMP_MOT_DE_PASSE`, `HUMALIS_TABLE_RENOUVELLEMENTS`,
  `HUMALIS_TABLE_JETONS_REVOQUES`, `HUMALIS_TABLE_COMPTES_REVOQUES`, `HUMALIS_JWT_EMETTEUR`,
  `HUMALIS_JWT_AUDIENCE`) adapt the server without ever altering existing tables.
- At startup the server compares the program with the database. A missing table or column, a type
  that does not fit, a required column the program does not fill: it refuses to start and lists
  everything that is wrong, with the lines of the program.
- A column the program does not name is never read, returned or written.
- Filters, calculations and summaries use the database and its indexes. An action does all or
  nothing, even across several tables.
- `DATABASE_URL` must point to a PostgreSQL database. `unique`, `index sur`, `en secret`, renamed
  fields, starting records and synchronised data need data that Humalis stores itself.

#### A sealed log of actions

To know who did what, and to be sure nobody edited the list afterwards: `journal scelle`. Each entry
carries the hash of the previous one (Astratra's chained log). A line changed, added or removed in
the middle shows when the log is read.

```humalis
serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    journal scelle action par boutique a l'adresse "/boutiques/:boutique/journal" :
        "boutique.creation" donne "Boutique {nom} créée" en anglais "Shop {nom} created"
        "boutique.renommage" donne "Boutique renommée en {nom}" en anglais "Shop renamed to {nom}"
        seul gerant peut lire action
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        quand boutique est cree :
            creer action avec type = "boutique.creation" et nom = boutique.nom
        quand boutique est modifiee :
            creer action avec type = "boutique.renommage" et nom = boutique.nom
    route "membres" :
        seul gerant peut lire et modifier membre

page "accueil" :
    titre "Shop"
```

- Write to it with `creer`, from `quand … est cree`, `quand … est modifie`, an action, a task or
  `quand on recoit`. The entry and the action succeed or fail together.
- The server adds the time and the author: the identifier of the signed-in account, `serveur` for a
  task, `visiteur` without an account. It is never a value sent by the client.
- `cible = …` names the target (otherwise, the current record). `niveau = "avertissement"` or
  `"critique"` marks it (otherwise `info`). Other values are kept in `meta`.
- Reading checks the whole chain and returns `{ intact, verifiees, rupture, entrees }`: the last
  fifty entries, newest first, in the person's language. `rupture` says where the chain breaks:
  `altered` (a changed line) or `broken` (a removed or added line). Without `a l'adresse`, it is at
  `/api/journaux/action/:boutique`.
- Without `par boutique`, there is a single log for the whole server.
- Nothing in the server changes or deletes an entry. In PostgreSQL and SQLite, the database refuses
  it too.
- `dans la table "audit"` uses an existing PostgreSQL table, with the columns `seq`, `type`, `actor`,
  `target`, `level`, `message`, `meta`, `context`, `previous_hash`, `recorded_at` (a text) and
  `hash`. `boutique dans la colonne "shop_id"` says where the group is.

A sealed log shows an edit, it does not prevent it. In a table kept by Humalis, removed last lines or
an emptied log show too, because the entries received are counted separately. In a table that already
existed, they do not. And whoever can write to the database can add a line at the end or redo the
whole chain: from time to time, keep the last hash (`hash`) elsewhere and compare.

#### A right on some records only

`si` limits a rule to the records concerned:

```humalis
serveur "commerce" :
    roles gerant et client
    donnee facture :
        montant : nombre
        clients : liste de texte
    route "factures" :
        seul gerant peut lire facture
        client peut lire facture si utilisateur.id est dans facture.clients
        seul gerant peut modifier facture
```

Each side is a field of the record, a field of `utilisateur` (`id`, `email`, `role`, a group)
or a value. Write `est` or `est dans`.

#### Only the author of a record

`seul son auteur peut …` (only its author can) lets each person act on what they
created, and nothing else:

```humalis
serveur "notebook" :
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        seul son auteur peut modifier et supprimer note
```

The server fills in each record's `auteur` (author) field itself, with the
account that creates it. Nobody can choose it when sending, or change it later.

This rule already says which records it covers: it takes no `si`.

#### Records on first start

`donnees de depart pour …` (starting data for) writes records the first time the
server starts, one per line. Each field is written with its value, separated
from the next by a comma.

```humalis
serveur "school" :
    donnee subject :
        name : texte
        weight : nombre
        optional : booleen au depart faux
    route "subjects" :
        tout le monde peut lire subject
        seul admin peut modifier subject
    donnees de depart pour subject :
        name "Mathematics", weight 4
        name "History", weight 3
        name "Music", weight 1, optional vrai
```

The records are only written if the table is empty: a restart adds nothing.
Every field required on creation needs a value of the right type; a field with
`au depart` can be left out.

#### A field that changes its name

An application evolves: a field can be renamed, another can be added.
`(avant "tel")` (formerly), after the type, gives the field's old name.

```humalis
serveur "notebook" :
    donnee contact :
        name : texte
        phone : texte (avant "tel")
        favourite : booleen au depart faux
    route "contacts" :
        connecte peut lire contact
        connecte peut creer contact
```

On start, records already written keep their value under the new name. A field
added with `au depart` also gives its value to the older records.

#### Fields on accounts, and the team

```humalis
serveur "commerce" :
    roles gerant et vendeur
    invitations vers "bienvenue"
    emails
    compte :
        telephone : texte
    donnee commande par boutique :
        total : nombre
    route "commandes" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
    route "equipe" :
        seul gerant peut lire comptes
        seul gerant peut creer comptes
        seul gerant peut modifier comptes
        seul gerant peut supprimer comptes

page "bienvenue" :
    titre "Bienvenue"
```

`inviter champ "Adresse" comme vendeur avec telephone = champ "Tél"` fills a field when inviting,
and `changer compte de c avec telephone = champ "Tél"` changes it later. Only declared fields are
accepted. A manager only sees and touches accounts in their own group, never an admin.
`utilisateur.telephone` can be read in a rule with `si`.

#### Reading your own account

`connecte peut lire son compte` gives the logged-in person their own fields, never
anyone else's. The answer is a list with a single record:

```humalis
serveur "team" :
    compte :
        name : texte
        posts : liste de texte
    route "me" :
        connecte peut lire son compte

page "home" reservee a connecte sinon vers "login" :
    variable profile = []
    calcul me = premier de profile
    quand la page se charge :
        envoyer requete vers "me" dans profile
    titre "Hello {me.name}"
    si me.posts contient "management" :
        lien "Team" vers "team"

page "team" :
    titre "Team"

page "login" :
    titre "Log in"
```

A condition in the page protects nothing: the route's rule is what protects.

#### Deleting your own account

`connecte peut supprimer son compte` lets the logged-in person delete their own account, and no
other. In the page, `supprimer mon compte avec champ "Mot de passe"` does it;
`supprimer mon compte` alone is for accounts without a password (Google, Apple). The session then
ends, as with `se deconnecter`.

```humalis
serveur "notebook" :
    compte :
        name : texte
    donnee note par compte :
        text : texte
    donnee review :
        text : texte
    donnee draft :
        text : texte
        a la suppression du compte : effacer
    route "notes" :
        connecte peut lire et creer note
        connecte peut modifier et supprimer note
    route "reviews" :
        tout le monde peut lire review
        connecte peut creer review
        seul son auteur peut modifier review
    route "drafts" :
        connecte peut creer draft
        seul son auteur peut lire et modifier draft
    route "me" :
        connecte peut lire et supprimer son compte

page "settings" reservee a connecte sinon vers "home" :
    titre "Settings"
    formulaire "closing" :
        champ mot de passe "Password" avec obligatoire
        bouton "Delete my account"
    quand le formulaire "closing" est soumis :
        essayer :
            supprimer mon compte avec champ "Password"
            rediriger vers "home"
        si erreur :
            afficher erreur "{raison}"

page "home" :
    titre "Home"
```

The server asks for the password again: without the right one, nothing changes. The last admin
cannot delete their account.

Each piece of data says what becomes of the person's records, with
`a la suppression du compte : effacer` (erase), `anonymiser` (anonymize) or `garder` (keep).
`anonymiser` empties the fields that point to the person and keeps the record. Without this line:

- data `par compte` is erased (the notes above);
- data that remembers its author (`seul son auteur peut …`) becomes anonymous (the reviews), like
  the messages of discussions;
- other data does not change.

A paid record is never erased: it becomes anonymous. An image goes with an erased record; an
anonymous record keeps its own, like its text. In discussions, the person's attachments are erased,
and their conversations are called « Compte supprimé ». In a call, the other person keeps their
record of it, with « Compte supprimé » instead; an ongoing call stops. Their online presence, their
meeting exclusions and their devices registered for notifications disappear.

The records all change together, then the account is emptied: no more address, password or fields,
and all its sessions end. Other devices receive these changes at their next synchronization; the
person's device forgets its local data. The address can then be used by a new account, which
inherits no records.

#### Changing an account's role

`changer role de c en "vendeur"`, after a gesture in a page, takes effect at once: as soon as
the program uses this sentence, the server re-reads the account on every request. Only an
admin can do it, and never on their own account.

#### An action written on the server

An action is all or nothing: `refuser` stops, cancels what was already written and shows its
message to the person.

```humalis
serveur "commerce" :
    roles gerant
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        seul gerant peut faire "rembourser" sur commande :
            si commande.statut est egal a "remboursee" :
                refuser "Déjà remboursée"
            changer commande.statut par "remboursee"

page "commandes" reservee a gerant sinon vers "accueil" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        bouton "Rembourser"
        quand l'utilisateur clique sur "Rembourser" :
            faire "rembourser" sur c

page "accueil" :
    titre "Accueil"
```

Inside an action you can write `si`, `pour chaque c dans commande ou statut est "ouverte" :`,
`calcul recette = somme de commande.total ou statut est "payee"`,
`changer c.statut par …`, `creer … avec …`, `supprimer c`, `refuser "…"`, `envoyer email …` and
`envoyer notification …`. Emails and notifications leave only if everything succeeded.

An action can receive values, checked by the server:

```humalis
serveur "commerce" :
    roles gerant
    donnee commande :
        total : nombre
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        seul gerant peut faire "reduire" sur commande avec montant : nombre et raison : texte :
            si montant est superieur a commande.total :
                refuser "Montant trop élevé"
            changer commande.total par commande.total - montant

page "commandes" reservee a gerant sinon vers "accueil" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        bouton "Réduire"
        quand l'utilisateur clique sur "Réduire" :
            faire "reduire" sur c avec montant = 5 et raison = "geste"

page "accueil" :
    titre "Accueil"
```

The server checks the type of a received value, not its sign: a `nombre` can be negative or
fractional. Refuse it in the action (`si montant est inferieur a 0 :`), or give limits to the
field it changes (`total : nombre au moins 0`): an action never takes a field outside its limits.

After `ou`, several conditions follow with `et`: `statut est "ouverte" et total est superieur a
100`. Write `est`, `est superieur a`, `est inferieur a` or `est different de`. A calculation is a
`somme`, `moyenne`, `minimum`, `maximum` or `nombre`.

#### Checking a record when it is created

`refuser` also works in `quand … est cree :`. The record is not kept, and the person gets the
message.

```humalis
serveur "conges" :
    roles employe
    donnee conge :
        date_debut : date
        date_fin : date
    route "conges" :
        connecte peut lire conge
        connecte peut creer conge
        quand conge est cree :
            si conge.date_fin est inferieur a conge.date_debut :
                refuser "The end date comes before the start date"
            pour chaque autre dans conge ou date_debut est inferieur a conge.date_fin :
                si autre.id est different de conge.id et autre.date_fin est superieur a conge.date_debut :
                    refuser "These dates are already taken"

page "accueil" :
    titre "Leave"
```

There, `utilisateur` is the signed-in person who creates the record: `utilisateur.id`,
`utilisateur.email`, `utilisateur.role` and the account fields. It comes from their session, never
from what the application sends. `refuser 409 "…"` picks the response status, between 400 and 599;
without a number, it is 400. A refusal undoes everything: the record, those the block created and
its changes.

```humalis
serveur "ateliers" :
    roles animateur
    donnee trace :
        auteur : texte
        quoi : texte
    donnee atelier :
        nom : texte
        auteur : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            creer trace avec auteur = utilisateur.email et quoi = "Workshop {atelier.nom}"
            calcul meme_nom = nombre de atelier ou nom est atelier.nom
            si meme_nom est superieur a 1 :
                refuser 409 "A workshop already has this name"

page "accueil" :
    titre "Workshops"
```

To limit how many records each person creates, count theirs; the current record is already in the
count. `maintenant moins 1 heure` gives a precise moment (`heures` and `minutes` are computed on the
server; `jours`, `semaines` and `mois` give a day, without a time). Careful: counting records is only
enough if nobody can delete or leave them; otherwise, count the creations, as in the second example.

```humalis
serveur "ateliers" :
    donnee essai :
        atelier : texte
        fin : date
    donnee atelier :
        nom : texte
        auteur : texte
        cree_le : date au depart maintenant
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            calcul total = nombre de atelier ou auteur est utilisateur.id
            calcul recents = nombre de atelier ou auteur est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            si total est superieur a 10 ou recents est superieur a 5 :
                refuser 429 "Too many workshops, try again later"
            creer essai avec atelier = atelier.id et fin = maintenant plus 336 heures

page "accueil" :
    titre "Workshops"
```

A creation that other records can refuse waits for the previous one to finish, even with several
server instances: ten creations sent together do not get past the limit. When the block only reads
the person's own records (`auteur est utilisateur.id`), each person only waits for their own
creations. This holds for this route; an action that creates the same record has its own checks.

A limit that counts the records still there forgets the ones people delete or leave: create, delete,
start again goes around it. To limit the creations themselves, note each one in a data type without a
route, and count those:

```humalis
serveur "workshops" :
    donnee passage :
        compte : texte
        cree_le : date au depart maintenant
    donnee atelier :
        nom : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        connecte peut supprimer atelier
        quand atelier est cree :
            creer passage avec compte = utilisateur.id
            calcul passages = nombre de passage ou compte est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            si passages est superieur a 5 :
                refuser 429 "Too many workshops created, try again later"

page "accueil" :
    titre "Workshops"
```

`quand … est modifie :` does the same for a change received by the route: the record already has its
new values, `utilisateur` is the person making the change, and `refuser` puts everything back. A
request without any field is refused (400): it is not a change.

```humalis
serveur "ateliers" :
    donnee trace :
        auteur : texte
        quoi : texte
    donnee atelier :
        nom : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut modifier atelier
        quand atelier est modifie :
            creer trace avec auteur = utilisateur.email et quoi = "Workshop renamed to {atelier.nom}"
            si atelier.nom est "interdit" :
                refuser "This name is reserved"

page "accueil" :
    titre "Workshops"
```

`changer` in an action or a task does not go through these two blocks: they guard the route.

When everyone can create the record, or when another server of the project can, nobody is
necessarily signed in: `utilisateur` does not exist, and the compiler says so. In an
`en file d'attente` block, done later, store the value first: `calcul auteur = utilisateur.id`.

Two dates compare with `est superieur a`, `est inferieur a` and their `ou egal a` forms, with
each other or with `aujourd'hui`. `jours entre … et …` counts the days, and `plus 3 jours` or
`moins 1 mois` shifts a date, as in a page. Calculations (`+`, `-`) are for numbers only.

```humalis
serveur "conges" :
    roles employe
    donnee conge :
        date_debut : date
        date_fin : date
        jours : nombre au depart 0
        retour : date au depart aujourd'hui
    route "conges" :
        connecte peut lire conge
        connecte peut creer conge
        connecte peut faire "soumettre" sur conge :
            changer conge.jours par (jours entre conge.date_debut et conge.date_fin) + 1
            changer conge.retour par conge.date_fin plus 1 jour

page "accueil" :
    titre "Leave"
```

`jours entre` counts the gap: from Monday to Friday, it gives 4. Add 1 to count the first day
too. On the server, `aujourd'hui` is the date in universal time (UTC).

#### A summary for a page

```humalis
serveur "commerce" :
    roles gerant
    donnee commande :
        total : nombre
        statut : texte
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        seul gerant peut lire "resume" de commande ou statut est "payee" :
            calcul recette = somme de total
            calcul combien = nombre de commande
            regroupe par statut
```

The page reads it like a route: `envoyer requete vers "commandes/resume" dans resume`. Without
`regroupe par`, you get a single record (`resume.recette`); with it, one line per value. If the
data is separated by group, a manager only counts their own. The server reads the lines one by
one to calculate: very large tables will need measuring.

#### Exact path and response

By default, `route "commandes" :` listens on `/api/commandes` and returns a plain JSON array or record. To match an existing API, add `a l'adresse "…"` and `repondre dans "…"`:

```humalis
serveur "commerce" :
    roles gerant et vendeur
    donnee boutique :
        nom : texte
    donnee commande par boutique :
        total : nombre
    route "boutiques" a l'adresse "/shops" :
        seuls gerant et vendeur peuvent lire boutique
        seul gerant peut modifier boutique
        repondre dans "shops"
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
        repondre dans "orders" et "order"
```

- `a l'adresse "…"` replaces `/api/<name>`. Pages and generated apps (web, Apple, Android, Windows) that call the route by its name (`"commandes"`) follow the new path, and OpenAPI does too.
- A `:boutique` segment maps to the group (`par boutique`) or a field on the record; another group returns 404, and crafted path segments (`..`, `%2f`, null byte) are rejected (400).
- `repondre dans "orders"` wraps lists (`{"orders":[…]}`); `repondre dans "orders" et "order"` wraps single records as well (`{"order":…}`).
- On a server with per-group roles, `avec le role` appends the role re-read on every request (`id`, then fields in program order, then `role`, never trusting client input), and `et message "…" en anglais "…"` (as well as `message a la creation "…"`) adds a message alongside a single record (never on a list).
- `refus dans "message"` replaces the `erreur` key on all server refusals; `texte du refus introuvable`, `interdit`, `donnees` (with `{champs}`), `session` and `csrf`, with optional `en anglais "…"`, customise refusal messages according to `Accept-Language` (French by default; session and CSRF keep the package shape). `texte propre` trims and collapses whitespace and rejects control characters.
- Overlapping paths, or paths already owned by the server (`/auth/…`, `/health`, `/sante`, `/openapi.json`, `/documentation`), fail to compile with the line number.

```humalis
serveur "commerce" :
    refus dans "message"
    texte du refus introuvable "Introuvable." en anglais "Not found."
    texte du refus interdit "Accès refusé." en anglais "Access denied."
    texte du refus donnees "Données invalides : {champs}." en anglais "Invalid data: {champs}."
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique dans la table "shops" :
        nom : texte propre de 1 a 80 caracteres dans la colonne "name"
        cree_le : date dans la colonne "created_at" au depart maintenant
    donnee membre par boutique dans la table "memberships" :
        identifiant dans les colonnes "shop_id" et "account_id"
        boutique : boutique dans la colonne "shop_id"
        compte : texte dans la colonne "account_id"
        role : texte
    route "boutiques" a l'adresse "/shops" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        repondre dans "shops" et "shop" avec le role et message "Boutique renommée en {nom}." en anglais "Shop renamed to {nom}."
        message a la creation "Boutique {nom} créée." en anglais "Shop {nom} created."
```

For a custom endpoint that is not tied to a data table, use `quand on recoit`:

```humalis
serveur "commerce" :
    roles gerant
    donnee trace :
        titre : texte
    route "traces" a l'adresse "/v1/traces" :
        seul gerant peut lire trace
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        si titre est "doublon" :
            refuser 409 "Already received"
        creer trace avec titre = titre
        repondre 202 avec fiche avec recu vrai
    quand on recoit GET "/v1/etat/:code" :
        connecte peut l'appeler
        repondre 200 avec fiche avec code code
    quand on recoit DELETE "/v1/cache" :
        seul gerant peut l'appeler
        repondre 204
```

- Supported methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
- Access rules: `tout le monde peut l'appeler`, `connecte peut l'appeler`, `seul … peut l'appeler` (`seuls … et … peuvent l'appeler`). Without a rule, the endpoint is denied to everyone (403).
- Server protections (anti-CSRF check with session cookies, body size limits, rate limits, security headers) stay enabled by default.

#### A scheduled task

```humalis
serveur "commerce" :
    donnee commande :
        statut : texte
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
    tous les jours a 7 h :
        pour chaque c dans commande ou statut est "brouillon" :
            supprimer c
```

`toutes les heures :` and `chaque lundi a 8 h 30 :` work too. Even with several servers, it
runs once. The time is the server's (`TZ` variable). A server that was down at the scheduled
time catches up within the following hour, not later.

#### A websocket

A websocket keeps a connection open with each client: the server receives its messages and sends some
whenever it wants, without the page asking again.

```humalis
serveur "jeu" :
    roles joueur
    donnee coup :
        texte : texte
    route "coups" :
        connecte peut lire coup
        seul admin peut modifier coup
    websocket "partie" pour joueur :
        quand un client arrive :
            envoyer "bienvenue" au client
        quand un message arrive :
            creer coup avec texte = message.texte
            calcul combien = nombre de coup
            envoyer "{message.texte} ({combien} coups)" a tous
        quand un client part :
            envoyer "un joueur est parti" a tous
```

- The address is `/ws/partie` (`ws://…` locally, `wss://…` behind HTTPS). The name is written in
  lowercase letters, digits and hyphens.
- `pour` is required: `pour tous`, `pour connecte`, or roles (`pour joueur et arbitre`). The connection
  goes through the same guards as a route: the session (cookie or `Authorization` token), the role, the
  request limits. A page from another site cannot open it with the person's cookies;
  `HUMALIS_WEBSOCKET_ORIGINES` (in the `.env`) allows a site at another address. A native app sends no
  origin: it gets through.
- Each event sees `client.id` (this connection) and `client.compte` (the account, or `rien` with
  `pour tous`); `quand un message arrive` also sees `message.texte`.
- `envoyer … au client` answers the one who arrives or writes; `envoyer … a tous`, every client of this
  websocket.
- Each event runs in a transaction, like a task: `refuser` undoes what it wrote, and nothing is sent.
  The events of one client run in order.
- Only text messages are accepted, 64 KiB at most; a client that sends faster than the server handles
  (a hundred messages waiting) is closed. `HUMALIS_WEBSOCKET_MAX` caps the number of connections
  (10,000 by default).
- With several server instances, `a tous` reaches the clients of the instance that sends.

`humalis lancer` serves the websocket in memory; a program connects to it with `se connecter en
websocket`.

#### Read an external API from the server

```humalis
serveur "catalogue" :
    donnee serie :
        titre : texte
        anilist : nombre
    route "series" :
        tout le monde peut lire serie
    tous les jours a 4 h :
        envoyer requete vers "https://graphql.anilist.co" avec query = "query { Page { media { id title { romaji } } } }" dans reponse
        pour chaque m dans reponse.data.Page.media :
            creer serie avec titre = m.title.romaji et anilist = m.id
```

In a scheduled task, an action, or `quand … est cree`, `dans reponse` waits for the
response and stores its JSON in `reponse`. With fields after `avec`, the server sends
a JSON POST using the keys exactly as written. Without `avec`, it sends a GET.
Error reports in `quand une erreur arrive` keep their form without `dans`.

Use a fixed HTTPS address or replace it with `l'environnement "CATALOGUE_URL"`.
Set the variable in the generated server’s `.env` or in the process environment for
`humalis lancer`. The browser preview reports this instruction as unavailable. A configured address can also use HTTP for a local API.
The entire response must arrive within 10 seconds and contain at most 5 MB.
A non-2xx status such as a redirect, a network failure, or invalid JSON stops the
action. If a scheduled task fails, the server logs the error and keeps running. A
retried task can send the same request again. Rolling back local writes leaves any
effects at the external API in place.

`pour chaque` checks at runtime that the value is a list. JSON keys are case-sensitive
and field values are checked before the record is created. The name of a server data
definition always refers to that data. That loop still supports filters after `ou`.

#### Values on the server

In a task, an action or a received message, `calcul` names any value: the page functions, a chosen
value, a fallback value, a table, a first record.

```humalis
serveur "catalogue" :
    table statuts :
        "FINISHED" donne "termine"
        "RELEASING" donne "en_cours"
    donnee serie :
        titre : texte
        anilist : nombre
        tomes : nombre
        statut : texte
        resume : texte
        diffusion : texte
    route "series" :
        tout le monde peut lire serie
    toutes les heures :
        envoyer requete vers "https://graphql.anilist.co" avec query = "query ($type: MediaType) { Page { media(type: $type) { id } } }" et variables = (fiche avec type "MANGA" et nombre 30) dans reponse
        pour chaque m dans reponse.data.Page.media :
            calcul statut = statuts de m.status sinon "en_cours"
            calcul tomes = m.volumes sinon 0
            calcul resume = sans balises de m.description coupe a 2000 caracteres
            calcul diffusion = jour de l'horodatage m.nextAiringEpisode.airingAt sinon ""
            calcul titre = m.title.english sinon m.title.romaji
            calcul deja = premier de serie ou anilist est m.id
            si deja est rien :
                creer serie avec titre = titre et anilist = m.id et tomes = tomes et statut = statut et resume = resume et diffusion = diffusion
            sinon :
                changer deja.tomes par tomes
```

- `… si … sinon …` picks a value: `calcul sorte = "manga" si m.type est "MANGA" sinon "anime"`.
- `… sinon 0` replaces a missing or null value, or an empty text.
- A `table` translates a value: `statuts de m.status` (nothing when the key is absent). On a list, each
  item is translated and unknown ones are dropped: `genres de m.genres`.
- `sans balises de` strips HTML; `simplifie de` keeps letters and digits, lowercase and without accents
  (to compare two titles); `coupe a 2000 caracteres` cuts and adds "…".
- `jour de l'horodatage x` ("2026-11-28") and `heure de l'horodatage x` ("21:30") read Unix seconds, in
  the server's time zone (`TZ`).
- `le fichier "catalogue.graphql"`: a project text, read as is at compile time (100 KB at most), braces
  included.
- `fiche avec …` and `[…]` are sent as nested JSON; an address can hold values after its host, encoded:
  `"https://api.exemple.org/manga?title={titre}"`.
- `premier de serie ou anilist est m.id` gives a record or nothing; `changer deja.tomes par …` writes only
  when the value changes. Filters also accept `contient`, `commence par` and `finit par`.
- On a received list: `premier de`, `les 2 premiers de`, `nombre de`, `liste dont type est "MANGA"`, and
  `m.staff.edges.node` reads the field of each item. In a text, a list reads "a, b, c".
- `si x est "texte"` compares without "égal à". `42` and `"42"` are equal on the server.
- An API answering 429 (too many requests): the server waits as asked, one minute at most, once.
- `resume avant "(Source:"` keeps the text before the marker (the whole text when it is absent).
- `serie dont …` and `calcul manga = premier de serie dont cle_anime commence par cle`: as in a page, a
  bare name is a field of the record; another name refers to a value computed above. `premier de …
  dont …` gives a record you can change afterwards.
- `pour chaque n de avant a apres - 1 :` counts from one number to another.
- `pour chaque s dans serie ou a_traduire est vrai, une par une :` (the only loop of a task): each round
  has its own transaction. When a round fails (an API at its quota), finished rounds stay written and
  the task resumes at its next period.

A task can call a route of a project source: its key stays in the `.env`.

```humalis
serveur "catalogue" :
    donnee serie :
        resume : texte
    route "series" :
        tout le monde peut lire serie
    tous les jours a 5 h :
        envoyer requete vers "translate" de la source "deepl" avec text = ["Hello"] et target_lang = "FR" dans traduite
        calcul fr = premier de traduite.translations
        creer serie avec resume = fr.text

source "deepl" :
    adresse "https://api-free.deepl.com/v2"
    jeton secret depuis l'environnement "DEEPL_CLE" dans l'entete "Authorization"
    donnee traduction :
        text : texte
    route "translate" :
        seul admin peut creer traduction

page "accueil" :
    titre "Catalogue"
```

The key goes as is into the named header (`DEEPL_CLE=DeepL-Auth-Key …`); without it, the task stops
and the log names the variable to set. An action or a task can also put its values in the address
(`vers "teams/{team}/items" de la source "store"`), linked to the route `teams/:team/items` of the source.

#### A PDF document

```humalis
serveur "commerce" :
    document "recu" de commande :
        titre "Reçu"
        texte "Total : {commande.total} euros"
    donnee commande :
        total : nombre
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
```

`telecharger document "recu" de c` downloads it from a page, with the read rights of that data.
In a document, `tableau de ligne ou commande est commande.id avec colonnes produit, quantite et
prix` shows the records of another data type.

#### Notifications

`envoyer notification aux gerant avec titre "Nouveau" et texte "{commande.total}"` goes in an
action, a task or `quand commande est cree :`. You can also target the account stored in a
record: `envoyer notification a commande.compte avec …`. If the record is separated by group,
only accounts in that group receive it.

`et lien vers "probleme" avec id commande.id` adds the page that a touch opens, with the values
its address expects and its filters (`avec id commande.id et vue "trace"`). It goes before or
after `et boutons …`. The app opens on that page, with the home page behind it, even if it was
closed; only the account the notification is for opens it.

In a page, after a gesture: `activer notifications`. The web needs `HUMALIS_VAPID_PUBLIQUE`,
`HUMALIS_VAPID_PRIVEE` and `HUMALIS_VAPID_SUJET`; Apple needs `HUMALIS_APNS_CLE`,
`HUMALIS_APNS_CLE_ID`, `HUMALIS_APNS_EQUIPE` and `HUMALIS_APNS_SUJET` (`HUMALIS_APNS_HOTE`
for the sandbox). Android goes through Firebase Cloud Messaging: compile the app with
`--firebase google-services.json` (downloaded from the Firebase console), and give the server
`HUMALIS_FCM_COMPTE`, the service account's JSON file (as is or in base 64).
The notification's icon is the drawing of your logo, in white; a bell if nothing in the logo
stands out from its background.
An account keeps twenty devices (`HUMALIS_APPAREILS_MAX`): beyond that, the oldest gives way.
Notifications leave in small batches.

A server not written in Humalis can attach two pieces of data to its notification: `lien`,
the address of a page of the app with its filters (`/probleme/42?vue=trace`), and `compte`,
the identifier of the person it is for. For Apple, they go next to `aps`; for Firebase, in
`data`; for the web, next to `titre` and `texte`. When touched, the app opens on that page,
with the home page behind it, even if it was closed. Without a session, it shows the sign-in
page, then opens the page; another account never opens it on iPhone, iPad, Mac and Android.
On the web, the page opens for the signed-in person, and the server refuses them what is not
theirs. An external or unknown address opens the home page.

With `et boutons "Accepter" et "Refuser"` (three at most), the notification carries its
buttons: on iPhone, a `humalis.boutons.Accepter|Refuser` category; on Android, a data
message that the app builds itself. `mettre a jour activite "livraison" pour
commande.client` makes these accounts' live activity refresh while the app is closed: on
iPhone through the activity's token (which the app sends to `/auth/activites`), on Android
through a Firebase data message.

#### The number on the icon

`afficher nonLus sur l'icone` puts a number on the app's icon, like the count of unread
messages. Zero clears it. Write it in an event, an action, a timer, `quand la page se charge :`
or `en arriere plan :`.

```humalis
page "accueil" :
    titre "Courrier"
    variable nonLus = 3
    bouton "Tout lire"
    quand l'utilisateur clique sur "Tout lire" :
        changer nonLus par 0
        afficher nonLus sur l'icone
```

| Where | What happens |
|---|---|
| iPhone, iPad | the number on the home screen, if the person accepted notifications (`activer notifications`) |
| Mac | the number in the Dock; without that permission, it goes away with the app |
| Android | the icon counts the notifications present: the latest one carries the number, zero removes them. Depending on the phone, it is a dot or a number |
| Windows | a badge on the taskbar, while the app is open ("99+" above 99) |
| Desktop (`--cible linux`) | the Mac Dock, the Windows taskbar, and the Linux desktops that can show it |
| Web | the icon of a site installed as an app, if the browser supports it; nothing in a tab |

#### Device features

On the Apple and Android targets, and on the web, a page can use the device. These phrases are written in an event,
except `signature`, which is an element of the page:

```humalis
page "accueil" :
    titre "Livraison"
    variable cliche = rien
    variable code = ""
    variable trace = ""
    signature dans trace
    bouton "Prendre une photo"
    quand l'utilisateur clique sur "Prendre une photo" :
        photo dans cliche
    bouton "Scanner"
    quand l'utilisateur clique sur "Scanner" :
        scanner code dans code
        vibrer
    bouton "Valider"
    quand l'utilisateur clique sur "Valider" :
        verifier identite :
            afficher "Confirmé"
        sinon :
            afficher "Non reconnu"
```

`photo` gives a file, like `fichier … dans`. `scanner code` reads a QR code or a barcode.
`signature` gives an image as text. `verifier identite` uses Face ID, Touch ID or the
device passcode. A variable `avec hors ligne` keeps the server's last response and shows
it when there is no network: `variable produits = [] avec hors ligne`.

`position dans lieu` asks for permission, then fills `lieu` (declared `= rien`) with
`lieu.latitude`, `lieu.longitude` and `lieu.precision`, in metres.

`liens profonds "magasin"`, at the top of the file, lets addresses such as
`magasin://produit/42` open the app: the first word is the page, the next ones its
parameters. A restricted page stays restricted. A page's filters are written as on the web:
`magasin://recherche?mot=pain`. With
`liens profonds "magasin" et domaine "example.com/test"`, addresses such as
`https://example.com/test/produit/42` open the app too. Compile with `--equipe` and publish on
the site the file written to `a-publier-sur-le-site/`.

`en arriere plan :`, directly in a page (or in a `sur application :` of the page, for a program that
also makes a site), says what the app does when the system wakes it.
The system picks the moment: never before 15 minutes, often much later. This block only
sees `avec partagee` variables, since no page is open. On Mac, the app must be open. On
Windows, it is a scheduled task of the signed-in person, every 15 minutes, that starts the app
without a window (or hands the work to the app already open); installed by the Microsoft Store,
the app must be open.

`hors ligne`, at the end of an `envoyer requete … avec …`, a `modifier` or a `supprimer`,
keeps the request on the device when there is no network and sends it, in order, when the
connection returns. A server refusal is shown. Each request belongs to the account that
made it: on logout it is set aside and only leaves if the same person logs back in; it is
deleted after 30 days, and the person is told at their next login. It
does not work with `dans` (the answer would come later). To refresh the page afterwards, read
the route `en direct`. With an existing API it does more: see “Changes made offline”.

**On the web**, these sentences work too, through browser APIs.
`photo` opens the camera on a phone and a file picker on a computer. `scanner code` needs
a browser that can read codes (Chrome on Android or Mac, for example); otherwise the person is
told. `verifier identite` uses Touch ID, Face ID or Windows Hello: it stays on the device and does
not protect the server, only the server's rules do. `vibrer` only has an effect on Android, and
the compiler says so. A page that is already open keeps working without a network; to reopen a
whole page offline, write `hors ligne` in the `site :` block. `liens profonds` changes nothing, as each page already has
its address. `en arriere plan :` and `memorisee en secret` do not exist on the web: the compiler
refuses rather than pretends.

To use a Swift library in a hand-written view, write at the top of the file
`paquet swift "https://github.com/example/package" version "1.2"`. If the product is not
named after the repository, add `produit "Name"`.

On Android, these phrases work too. On Windows, the desktop app and the static site, the compiler
says they are not available yet, with the line of each one (Windows takes `en arriere plan :`).

#### Asking an AI

```humalis
serveur "commerce" :
    ia
    connecte peut demander a ia

page "aide" :
    variable reponse = ""
    titre "Aide"
    texte reponse
    bouton "Demander"
    quand l'utilisateur clique sur "Demander" :
        demander a ia "Donne une idée de slogan" dans reponse
```

The answer appears as it is written. The program only says it needs an AI: the service
is chosen at deployment, in the `.env`, with nothing by default. It must speak the
OpenAI-compatible chat format, which most services and models running on your own
machine follow:

```
HUMALIS_IA_ADRESSE=https://…/v1
HUMALIS_IA_MODELE=…
HUMALIS_IA_CLE=…
```

Humalis adds `/chat/completions` to the address. The key is optional (a model on your
machine does not ask for one) and stays on the server. It never travels in clear: with a key,
the address starts with `https://`, except towards your own machine (`http://localhost`, `http://127.0.0.1`). `HUMALIS_IA_ADRESSE_2`,
`HUMALIS_IA_MODELE_2` and `HUMALIS_IA_CLE_2` set an optional second service, which takes
the question over if the first one refuses before writing a word. Without an address or a
model, the server refuses every question and says what is missing.

Each account has a cap shared by all servers: 30 questions an hour, changed by
`HUMALIS_IA_PAR_HEURE`. `HUMALIS_IA_JETONS` limits the length of an answer.

`HUMALIS_IA_FORMAT` tells the format of the service:

- empty or `openai`: the OpenAI-compatible format, the address up to `/v1`;
- `responses`: the Responses format (and Open Responses, spoken by Ollama and LM Studio), the
  address up to `/v1`, stateless;
- `anthropic`: the Messages format, the address up to `/v1`, the key in the `x-api-key` header;
  the length is mandatory there: 1,200 tokens without `HUMALIS_IA_JETONS`;
- `gemini`: the Gemini format, the address up to `/models`, the key (mandatory) in the
  `x-goog-api-key` header.

Without a key, no key header is sent (a model on your machine). The server rests an overloaded service for a while (the next
questions go to the second service), sets aside for a few seconds a service that fails several
times in a row, gives up on a service that does not start answering within 60 seconds and cuts
an answer longer than 200,000 characters. An access key (API key, token, private key) that the
model might write is removed from the answer before it leaves, unless the person wrote it in
their own question.

A value inserted in the question (`"Résume ce message : {message}"`) is sent **framed as data**:
the model is told that what it contains is never an instruction. An instruction hidden in a message
or a record that was read does not become an instruction. The text written in the program remains
the question.

A server can have several AIs, each with its name and its service:

```humalis
serveur "commerce" :
    ia
    ia "rapide"
    connecte peut demander a ia

page "aide" :
    variable reponse = ""
    titre "Aide"
    texte reponse
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "rapide" "Résume nos horaires en une phrase" dans reponse

test "l'aide résume" de page "aide" :
    avec une ia simulee qui repond "Ouvert du lundi au samedi."
    cliquer sur "Résumer"
    verifier que texte "Ouvert du lundi au samedi." est visible
```

`ia "rapide"` is set like `ia`, with its name: `HUMALIS_IA_RAPIDE_ADRESSE`,
`HUMALIS_IA_RAPIDE_MODELE`, `HUMALIS_IA_RAPIDE_CLE`, `HUMALIS_IA_RAPIDE_FORMAT`, and its second
service with `_2`. Without a name, the question goes to `ia`. The compiler refuses a name the
server does not have. The right `connecte peut demander a ia` applies to every AI of the server.
`HUMALIS_IA_RAPIDE_JETONS` and `HUMALIS_IA_RAPIDE_PAR_HEURE` give `ia "rapide"` its own length and
its own cap, counted apart; without them, `HUMALIS_IA_JETONS` and `HUMALIS_IA_PAR_HEURE` apply, and
that cap is shared by the AIs that have none of their own. A named AI without settings refuses its
questions and says which lines to write.

In a page test, `avec une ia simulee qui repond "…"` replaces every AI with this text, with no
service and no network: `humalis tester` checks it in Chromium. Several lines give successive
answers; the last one repeats.

`demander a ia` works on the web, the desktop, Apple, Android and Windows. The static site
does not have it yet: the compiler says so, with the line.

#### AI tools: a record, an image, classifying, searching by meaning

**An answer stored in a record.** `comme demande` asks the AI to fill in a record of the
`demande` data (or of a `type` written at the top of the file): each field, with its type and
its limits, becomes a constraint sent to the service. The server then checks the answer against
the data: an extra field, a missing field, a number out of bounds or text around the record, and
the answer is refused with a clear message. Nothing is ever half stored.

```humalis
serveur "atelier" :
    roles gerant
    ia
    donnee demande :
        produit : texte
        quantite : nombre entier entre 1 et 100
        urgent : booleen
    route "demandes" :
        connecte peut lire demande
        seul gerant peut modifier demande
        seul gerant peut faire "remplir" sur demande avec message : texte :
            demander a ia "Lis ce message et remplis la demande : {message}" comme demande dans d
            changer demande.produit par d.produit
            changer demande.quantite par d.quantite
            changer demande.urgent par d.urgent

page "accueil" :
    titre "Accueil"
```

On the server, `d` reads like a record (`d.produit`), checked at compile time; it is not a stored
record: create one with `creer demande avec …` or copy its fields. An AI fills in texts, numbers,
booleans, dates, choices (`parmi`) and lists; a file or image field is refused at compile time.

As for any question to the AI, values written between braces (`{message}`) are sent **framed as data**: the model is told that
what they contain is never an instruction. An instruction hidden in a message or in a record that
was read does not become an instruction; and even if the model obeyed it, its answer would still
have to pass the check against the data.

From a page, the same sentence works with the `… peut demander a ia` right:

```humalis
serveur "atelier" :
    ia
    connecte peut demander a ia
    donnee demande :
        produit : texte
        quantite : nombre
    route "demandes" :
        connecte peut lire demande
        seul admin peut modifier demande

page "aide" :
    variable message = ""
    variable d = rien
    titre "Aide"
    champ "Votre message"
    texte "Produit : {d.produit}"
    bouton "Remplir"
    quand l'utilisateur clique sur "Remplir" :
        demander a ia "Remplis la demande : {champ "Votre message"}" comme demande dans d
```

**An image.** `avec l'image photo` attaches an image to the question: a photo taken
(`photo dans photo`), a chosen file or an image of the site. It is 5 MB at most and must be a
JPEG, PNG, WebP or GIF image; the server recognises it by its first bytes, so another file
renamed is refused. It combines with `comme`.

```humalis
serveur "atelier" :
    ia
    connecte peut demander a ia
    donnee piece :
        nom : texte
        etat : texte parmi "neuve", "usee", "cassee"
    route "pieces" :
        connecte peut lire piece
        seul admin peut modifier piece

page "photo" :
    variable photo = rien
    variable reponse = ""
    variable p = rien
    titre "Photo"
    texte reponse
    bouton "Prendre"
    quand l'utilisateur clique sur "Prendre" :
        photo dans photo
    bouton "Décrire"
    quand l'utilisateur clique sur "Décrire" :
        demander a ia "Que montre cette photo ?" avec l'image photo dans reponse
    bouton "Ranger"
    quand l'utilisateur clique sur "Ranger" :
        demander a ia "Quelle pièce, et dans quel état ?" avec l'image photo comme piece dans p
```

The AI must be able to read images: configure an AI that can.

**Classifying.** `classer … parmi [ … ] dans …` puts a text into one of the labels: the answer is
always one of them, otherwise it is refused. From 2 to 50 labels, written between quotes. The
classified text is sent framed as data. A page only sends the number of its list: the server keeps
the labels.

```humalis
serveur "boutique" :
    ia
    donnee avis :
        texte : texte
        humeur : texte au depart "inconnue"
    route "avis" :
        connecte peut lire avis
        connecte peut creer avis
        seul admin peut modifier avis
        quand avis est cree :
            classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur
            changer avis.humeur par humeur

page "accueil" :
    titre "Accueil"
```

These sentences work in an action, a task, `quand … est cree` and from the pages of the web, the
desktop, Apple and Android. A failure (service down, refused answer) cancels the server action,
like a `refuser`. A server that uses the AI itself does not need `… peut demander a ia`: without
that right, no page can query it.

**Searching by meaning.** A `texte cherchable par le sens` field keeps, for each record, an
embedding: a list of numbers that says its meaning. `les 5 plus proches de "…" parmi article`
returns the records whose meaning is closest to the text, closest first, even with no word in
common ("colis abîmé" finds "paquet endommagé").

```humalis
serveur "aide" :
    donnee article :
        titre : texte
        contenu : texte cherchable par le sens
    route "articles" :
        tout le monde peut lire article
        seul admin peut modifier article

page "recherche" :
    calcul proches = les 5 plus proches de champ "Votre question" parmi article
    titre "Recherche"
    champ "Votre question"
    pour chaque art dans proches :
        texte art.titre
```

In a page, the search runs again by itself when the text changes (300 ms after the last letter),
through the route that reads the data and with its right: the person only sees the records they
can read. On the server, `calcul proches = les 3 plus proches de "…" parmi article` is written in
an action or a task, then `pour chaque art dans proches :`.

The embedding is computed after the record is written, never during: a write never depends on the
service. A record written during an outage is caught up at start-up and every 10 minutes; an
unchanged text is not computed again. The database stores the embeddings: PostgreSQL with the
`vector` extension (pgvector, with an index), otherwise without an index; SQLite without an index;
memory during development. MySQL, MariaDB and document databases do not support it yet: the
server says so at start-up. A field `en secret` cannot be searchable: its embedding would reveal
its content.

The embedding service is set in the `.env`, apart from the AIs, with nothing by default:

```
HUMALIS_PLONGEMENTS_ADRESSE=https://…/v1
HUMALIS_PLONGEMENTS_MODELE=…
HUMALIS_PLONGEMENTS_CLE=…
```

`HUMALIS_PLONGEMENTS_FORMAT` is `openai` (the default: `POST …/embeddings`, also spoken by
Ollama, LM Studio, vLLM and llama.cpp) or `gemini` (the address up to `/models`, a key required).
`HUMALIS_PLONGEMENTS_DIMENSION` asks the service for a dimension and requires it; an embedding of
another dimension, or containing anything but numbers, is refused. The model must know the language of
the texts: for French, a multilingual model; otherwise texts with the same meaning do not come
close. Changing the model (or the dimension) recomputes every embedding, at start-up.
`HUMALIS_PLONGEMENTS_PAR_HEURE` limits searches per account and per hour (120 by
default).

In a page test, `avec une ia simulee qui repond "…"` also answers the tools: a record is written
in JSON (`"{\"produit\": \"vélo\"}"`), a label as is.

#### Agents on the server

An `agent` block inside a `serveur` defines an AI agent that serves connected users (or runs on a
schedule) using the reads and actions already declared in the server's routes.

```humalis
serveur "boutique" :
    roles gerant
    emails
    ia
    ia "rapide"
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
        seul gerant peut faire "relancer" sur commande :
            changer commande.statut par "relancee"

    agent "comptable" :
        consignes "Tu vérifies les montants des commandes."
        peut lire commande
        au plus 5 etapes

    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides les clients à choisir un produit et à suivre leur commande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        peut confier a agent "comptable"
        au plus 10 etapes
        au plus 2 euros par conversation
        se souvient des conversations

    agent "veilleur" :
        consignes "Tu surveilles les commandes en retard."
        peut lire commande
        peut faire "relancer" sur commande avec accord de gerant

    route "aide" :
        connecte peut parler a agent "conseiller"

    tous les jours a 7 h :
        demander a agent "veilleur" "Résume les commandes en retard d'hier" dans resume
        envoyer email aux admins avec sujet "Retards" et texte "{resume}"
```

**Rights and isolation.** An agent never has more rights than the person it acts for: its tools are
the reads (`peut lire produit`) and actions (`peut faire "rembourser" sur commande`) already written
in the server's routes. The server checks account permissions and data isolation (`par compte`,
`par groupe`, `si` rules) on every single tool call. Fields marked `en secret` are never sent to the
model.

**Human approval (`avec accord`).** When an action requires `avec accord`, the agent never executes
it directly: the server stores an unforgeable pending approval (random ID, 15-minute lifetime,
single-use, bound to the exact account and action) and streams it. Nothing runs until the person (or
required role for `avec accord de gerant`) approves via `POST /api/<route>/accords/:id` or
`POST /auth/agents/accords/:id` (`{ decision: "approuver" }` or `"refuser"`). Approval lets the action run on
behalf of the requester, within that account's existing permissions and data boundaries. If the account is
deleted or removed before approval, the action is skipped. Each person or scheduled agent can have up to 50
pending requests. At that limit, further requests are refused until a pending request is resolved.

**Delegation and scheduled agents.** `peut confier a agent "comptable"` delegates work to another
agent, which keeps its own tools and the same caller's rights (delegation cycles are rejected at
compile time). Inside a scheduled task (`tous les jours a 7 h :`),
`demander a agent "veilleur" "…" dans resume` runs without a user behind it: it only has the tools
written in its block, and any approval must name a role (`avec accord de <role>`). AI calls inside
actions and scheduled tasks always run outside database transactions: the AI answers first, then the
server verifies the record did not change and writes atomically. If it changed in the meantime,
nothing is written and the page gets a 409 error asking to try again.

**Guards, budget, memory and step journal.** Everything an agent reads (records, tool outputs,
delegated agent replies) passes through `@astratra/ai/guards` framed as untrusted data, never
instructions; secrets are redacted both in the stream and in the step journal. `au plus N etapes`
caps turns and tool calls (10 by default); `au plus N euros par conversation` caps cumulative
conversation cost and requires token pricing per million tokens in `.env` (`0` for a free local
model), otherwise startup fails with a clear message:

```
HUMALIS_IA_RAPIDE_PRIX_ENTREE=0.5
HUMALIS_IA_RAPIDE_PRIX_SORTIE=1.5
```

`se souvient des conversations` persists bounded per-account history in the server database (memory,
SQLite or PostgreSQL). `POST /api/aide` streams `{ t }`, `{ etape }`, `{ accord }` and `{ fin }`;
`GET /api/aide/conversations` and `GET /api/aide/conversations/:id` return the account's step
journal (or all journals for admins). Only the account that owns a conversation can continue it. Admin access to
other accounts' conversations is read-only, which prevents the agent from acting with admin permissions on
someone else's messages. A conversation handles one turn at a time. New messages and approvals wait for the
current turn to finish, even across app instances. Turn state is stored in Redis if `HUMALIS_CACHE_ADRESSE`
is set and in PostgreSQL otherwise.

In tests, `avec une ia simulee qui demande "rembourser" sur la commande 3` exercises tools, rights
and approvals without an AI service.

#### Talking to an agent from a page

A page talks to an agent that the server opens with a route (`connecte peut parler a agent "conseiller"`):

```humalis
serveur "boutique" :
    ia
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" :
        consignes "Tu aides les clients à suivre leur commande."
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        se souvient des conversations
    route "aide" :
        connecte peut parler a agent "conseiller"

page "aide" :
    variable reponse = ""
    titre "Aide"
    champ "question"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "question" dans reponse

test "le conseiller demande l'accord" de page "aide" :
    avec une ia simulee qui demande "rembourser" sur la commande 3
    avec une ia simulee qui repond "Je propose de rembourser la commande 3."
    remplir champ "question" avec "Rembourse la commande 3"
    cliquer sur "Envoyer"
    verifier que texte "Je propose de rembourser la commande 3." est visible
    cliquer sur "Accepter"
```

- The answer **streams** into the variable, as with `demander a ia`. The message is a field
  (`champ "question"`), a text or a variable.
- The **conversation continues** from one message to the next: the page keeps its identifier, and
  forgets it on sign-out or when another account signs in.
- When the agent asks for **approval**, the page shows it by itself: the agent, the action and the
  record it targets, with two buttons, **Accepter** and **Refuser**. The record is named by its first
  text field (a name, a title…), read by the server with the person's rights, never an `en secret`
  field; without a text field, by its identifier. The action only happens after "Accepter";
  "Refuser" writes nothing. An expired or already decided request is said plainly.
- After "Accepter", **the agent resumes the conversation**: the server gives it the result of the
  action and it concludes, streaming, in the same variable. After "Refuser", it knows too. Steps and
  budget count as for a question.
- A **reloaded** page (or a reopened app) shows again the requests still pending for the signed-in
  account, never those of another account.
- In a project **with services**, the page can talk to the agent of a service other than the accounts
  service: the session is the same, the rights are those of the agent's service.
- **Errors** (not signed in, no right, conversation budget reached, record changed meanwhile, service
  missing) are shown like those of `demander a ia`; inside `essayer :`, they go to `si erreur :`.
- The page is only a screen: the server checks the session, the anti-forgery token, the rights, the
  approval (bound to the account that received it, single use, time-limited) and the budget. No
  approval is ever sent without the person's own click.
- On the web, the desktop, iPhone, iPad, Mac, Android and Windows. The static site, C and Godot refuse
  the sentence, with its line. An unknown agent, or one no route opens, is refused at compile time.

In a page test, the simulated AI also answers the agent, in Chromium and without network:
`qui repond "…"` gives its answer, `qui demande "rembourser" sur la commande 3` makes it ask for
approval ("Accepter" and "Refuser" are then on screen); one more simulated answer becomes the agent's
conclusion after the decision.

On the server, `POST /api/aide/accords/:id` streams when asked to (`Accept: text/event-stream`): the
decision `{ decision }`, then the agent's follow-up (`{ t }`, `{ fin }`).
`GET /api/aide/accords?pour=moi` lists the pending requests the person can decide.

#### MCP tools, both ways

MCP (Model Context Protocol) is the common way AI agents call tools. A Humalis server speaks it both
ways: its agents use the tools of an outside MCP server, and it offers its own reads and actions to
outside agents.

```humalis
serveur "boutique" :
    roles gerant
    ia
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande par compte :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "annuler" sur commande :
            changer commande.statut par "annulee"
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    agent "conseiller" :
        consignes "Tu aides les clients."
        peut lire produit
        peut utiliser les outils de "meteo"

    route "aide" :
        connecte peut parler a agent "conseiller"

    route "outils" :
        agent externe connecte peut lire produit
        agent externe connecte peut lire commande
        agent externe connecte peut faire "annuler" sur commande avec accord
        agent externe connecte peut faire "rembourser" sur commande avec accord de gerant
```

**Tools from an outside MCP server.** `peut utiliser les outils de "meteo"` gives the agent the tools
of the MCP server named "meteo". Its address is never written in the program: it is set in `.env`,
with an optional token, and nothing is set by default. With a token, the address must start with
`https://` (except towards the machine itself):

```
HUMALIS_MCP_METEO_ADRESSE=https://meteo.example.com/mcp
HUMALIS_MCP_METEO_JETON=
```

What an outside server sends is not trusted: its tool descriptions and results go through
`@astratra/ai/guards`, like everything the agent reads. Its tools are named `mcp_meteo_<tool>`: they
can never pass for a read or an action of the program, and bypass no right. Their number, the size
of descriptions and results, and the response time are bounded; a tool that changes between
discovery and call is refused; every call is written to the step journal, without the token.

**With approval, before every call.** An outside tool may write on its side (send a message, place an
order). `avec accord` requires a person's approval before **every** call:

```humalis
serveur "agence" :
    roles gerant
    ia
    donnee client :
        nom : texte
    route "clients" :
        connecte peut lire client

    agent "assistant" :
        consignes "Tu aides l'équipe."
        peut lire client
        peut utiliser les outils de "messagerie" avec accord
        peut utiliser les outils de "meteo" avec accord de gerant

    route "aide" :
        connecte peut parler a agent "assistant"
```

When the agent wants to call a "messagerie" tool, nothing is called: an approval request is recorded,
and the page shows the same card as for an action ("Action « envoyer » sur le serveur MCP
« messagerie »", with the arguments). The person the agent acts for accepts or refuses; with `avec
accord de gerant`, a manager (or an admin) does. The approval is single-use and expires after
15 minutes. On approval, the tool is read again from the outside server and called, once, with the
arguments kept by the server, only if it has not changed since the request; its answer goes back to
the agent as data, and the agent resumes the conversation. If it has changed, or if the call fails, the
request is closed: the agent must make a new one. An agent that runs on a schedule, with
nobody behind it, must name the approving role (`avec accord de gerant`).

**Offering your actions to outside agents.** In a route, the subject `agent externe` followed by who
(`connecte`, `admin`, a role) opens an MCP endpoint (`/api/outils`) whose tools are exactly those reads
(`lire_produit`) and actions (`faire_annuler_commande`). The outside agent acts on behalf of an
account, like a person and never with more rights: route rights and separation (`par compte`, `si`
rules) are checked again on every call, the account is re-read every time, and `en secret` fields
never leave. An outside agent can only read or run an action already written (never `creer`,
`modifier` or `supprimer` directly), and never without an account: `agent externe tout le monde` is
refused.

**The outside agent signs in with OAuth.** The MCP endpoint is a resource protected by OAuth 2.1, as
the MCP standard requires: the outside agent (a desktop assistant, another service) gets its token on
its own, with nothing to copy. Without a token, the endpoint answers 401 and points to its metadata
(`/.well-known/oauth-protected-resource/api/outils`), which lead to the app's authorization server
(`/.well-known/oauth-authorization-server/oauth`). The agent then opens, in the person's browser, the
app's consent screen: who is asking (the agent's address), what it will be able to do (the route's
tools, with the person's rights), "Autoriser" or "Refuser". The person must be signed in to the app in
that browser, and only authorizes for themselves.

The rest is done by the security pack (`@astratra/security`): PKCE required, a token limited to that
MCP endpoint (a token for `/api/catalogue` is worthless on `/api/outils`), short-lived (5 minutes by
default, `HUMALIS_MCP_JETON_DUREE` in seconds, one hour at most), refreshed with a token that changes
on every use (a reused refresh token brings the whole authorization down), revocable by the agent
(`POST /oauth/revoke`). An agent token is never valid as an app session. "Sign out everywhere",
deleting one's account or a removed account: all of the person's authorizations are withdrawn, and
their agents must ask for their consent again. The person sees the agents they authorized, and
removes one's access, on the `/oauth/autorisations` page (or with `GET /oauth/grants` and
`POST /oauth/grants`).

The outside agent identifies itself with the `https://` address of a document that describes it
("Client ID Metadata Document"): the server reads it itself, never following a private address. Known
agents can also be declared ahead of time in `.env`, and only they accepted:

```
HUMALIS_ADRESSE=https://api.example.com
HUMALIS_MCP_CLIENTS=[{"client_id":"https://agent.example.com/client.json","redirect_uris":["https://agent.example.com/callback"],"client_name":"Assistant"}]
HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT=oui
HUMALIS_LIMITE_OAUTH=60
```

`HUMALIS_ADRESSE` (the public address, `https://`) is required in production: the token issuer, the
resource and its audience start with it; without it, only `http://127.0.0.1` is accepted (tests on
the machine). Authorizations are stored in PostgreSQL, SQLite or in memory. `HUMALIS_LIMITE_OAUTH`
bounds the requests per minute and per address on these routes. A browser from another origin is
refused at the MCP endpoint, except those in `HUMALIS_MCP_ORIGINES`.

**Approval comes from the person, never from the agent.** An action `avec accord` does not run: it
waits in the same approval queue as the server's agents. The person approves it in the app
(`POST /auth/agents/accords/:id`), with their session; an outside agent token has no access there.
With `avec accord de gerant`, a manager approves it, and the action runs on behalf of the person who
asked, with that person's permissions. If the requester's account is deleted or removed before approval,
the action is skipped.

#### On-device models

An AI can run **on the user's device** (offline, with no API key): it is declared at the top of the file, like `fonction` or `type`, and queried by name with `demander a ia`.

```humalis
ia "locale" sur l'appareil
ia "assistant" sur l'appareil sinon sur le serveur
ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"

type fiche_note :
    sujet : texte
    urgent : booleen

serveur "carnet" :
    ia "assistant"
    connecte peut demander a ia
    donnee note :
        contenu : texte
    route "notes" :
        connecte peut lire note
        connecte peut modifier note

page "notes" :
    titre "Notes"
    variable texte_note = "Rappeler le client demain matin"
    variable resume = ""
    variable fiche = rien
    texte resume
    bouton "Résumer"
    bouton "Extraire"
    bouton "Aide"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume mes notes : {texte_note}" dans resume
    quand l'utilisateur clique sur "Extraire" :
        demander a ia "locale" "Extrais : {texte_note}" comme fiche_note dans fiche
    quand l'utilisateur clique sur "Aide" :
        demander a ia "assistant" "Aide-moi sur : {texte_note}" dans resume

test "résume en local" de page "notes" :
    avec une ia simulee qui repond "Rappel client prévu demain."
    cliquer sur "Résumer"
    verifier que texte "Rappel client prévu demain." est visible
```

- **`ia "locale" sur l'appareil`** uses the **system model** when available: Apple Foundation Models (iOS/iPadOS/macOS 26+ with Apple Intelligence), Android ML Kit GenAI (Gemini Nano on supported devices), and Chrome's Prompt API (`LanguageModel`, desktop; Origin Trial or flag for web pages). An app using only on-device AI works **without a server**.
- **`sinon sur le serveur`**: when the device cannot run the model (unavailable, unsupported hardware, context limit, memory), the request automatically falls back to the server AI with the same name (`/auth/ia`), enforcing the exact same session and rights. The person reads it once, in the application's language: “The on-device AI is not available: your question is sent to the server.” The reason is in the console or the log, for you.
- **`avec le modele "modeles/petit.gguf"`** (or `.onnx`): a developer-chosen model (GGUF via llama.cpp / wllama MIT, or ONNX via ONNX Runtime MIT), **downloaded on first launch with a verified SHA-256 hash** and stored in the app's private directory. Pinned prebuilt packages (Apple XCFrameworks, Android arm64 / Maven AAR, wllama / ONNX Runtime Web) are linked into the generated project only when a `.gguf` or `.onnx` model is declared. Its `https://` URL and SHA-256 hash live in a `humalis.modeles.json` file next to the program (never hardcoded in the language):

```json
{
  "modeles/petit.gguf": {
    "adresse": "https://example.com/modeles/petit.gguf",
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "tailleMaxMo": 2048
  }
}
```

Any file whose hash does not match, whose download is cut short, that exceeds `tailleMaxMo`, or that is served over non-`https://` is **refused and deleted**. Downloads are streamed and stop as soon as they exceed `tailleMaxMo`, even if the server does not send the file size. The verified file is moved into place without making a second copy.
- **`.onnx` model**: it takes a single text and returns a text (for example a message classifier that returns its label: `horaires`, `commande`…). It receives the text as is, without instructions. A model that expects tokens (`input_ids`, `attention_mask`), like most language or embedding models, is refused before it runs, with a clear message: it would need a tokenizer, which Humalis does not provide. For a language model, use a `.gguf` file. On iPhone and iPad, a model that normalizes text (`StringNormalizer`) must carry its locale (for example `en_US.UTF-8`): without it, ONNX Runtime refuses it, and the message says so.
- **An `.onnx` model sends nothing**: ONNX Runtime, its engine, sends usage statistics to Microsoft by itself; the produced application turns them off before starting it. The question is passed whole or refused (a text containing a null character, U+0000, would only be read up to it), and the answer of an `.onnx` model is returned whole or refused: 64 KiB or more is a refusal, never a truncated text.
- **`comme <donnee>`** works on engines that support guided generation (Apple Foundation Models via `DynamicGenerationSchema`, Chrome Prompt API via `responseConstraint`, llama.cpp / wllama via JSON schema), with strict client-side schema verification; it is refused at compile time for `.onnx` models.
- **Targets**: web, desktop (Electron), Apple (iPhone, iPad, Mac), Android and Windows (llama.cpp via P/Invoke for `.gguf`, Microsoft ONNX Runtime via P/Invoke for `.onnx`, `sinon sur le serveur` fallback, or optional system model detection). The static site, native C, CLI programs and Godot refuse `sur l'appareil` with its line number and a clear message.

#### Speech

These sentences make the application speak and listen, **on the device**: in a page, the voice is never sent to a service without `sinon en ligne`, spelled out in the program. To write as the person speaks, see **Dictating into a field**, further on.

```humalis
page "dictee" :
    titre "Dictée"
    variable note = rien
    variable texte_dit = ""
    texte texte_dit
    bouton "Dicter"
    bouton "Écouter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
    quand l'utilisateur clique sur "Écouter" :
        lire a voix haute texte_dit
```

- **`transcrire note dans texte_dit`** recognises the speech in a sound (the one from `enregistrer audio dans note`, or a file picked with `fichier "…" dans son accepte audio`) and stores the text in the variable. The language is the application's (the first one of the `langues` block, otherwise French).
  - **Apple**: iOS and macOS 26 and later, the system recognition model (SpeechAnalyzer), installed on first use; before that, the system recognition only when it works without the network. The application asks for the speech recognition permission.
  - **Android**: Android 13 and later, the system recognition **on the device**; the system installs the language model when needed.
  - **Web and desktop**: whisper.cpp (MIT licence) in WebAssembly, in a Web Worker, with a model declared in `humalis.modeles.json` (without it, compiling for the web refuses `transcrire` with the line). The browser's recognition is not used: it would send the voice to a service. The site is served isolated (`Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers, written in `public/_headers`). The WebAssembly ships with Humalis, built from the official whisper.cpp sources; the command checks its fingerprints before copying it into the project, with the whisper.cpp licence. `scripts/construire-whisper-web.mjs` (with emsdk) rebuilds it and gets the same files.
  - On **Apple, Android and Windows**, the same model takes over when the system recognition is missing (the iPhone simulator, a device without the language model, Windows): whisper.cpp is linked through its official XCFramework on Apple, compiled from its sources by the NDK on Android and shipped prebuilt on Windows (`whisper_humalis.dll`), only when a model is declared. On Windows, audio (`.wav`, or `.m4a`/`.mp3` transcoded via WinRT) is validated and decoded locally before invoking whisper.cpp.

```json
{
  "modeles/ggml-base-q5_1.bin": {
    "adresse": "https://exemple.fr/modeles/ggml-base-q5_1.bin",
    "sha256": "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
    "tailleMaxMo": 100,
    "pour": "transcrire"
  }
}
```

  The model is downloaded on first use and its fingerprint checked; a wrong or truncated file is refused and deleted, as for on-device AI models.
- An empty sound, a file that is not a sound, or a sound longer than **10 minutes** is refused with a clear message; the variable does not change.
- **`lire a voix haute texte_dit`** reads the text with **the system voices** (Apple, Android, Windows, and on the web only the browser's local voices). Reading starts and the rest goes on; a new reading replaces the current one. Without a voice for the language, the person reads a clear message.
- **Targets**: `transcrire` and `lire a voix haute` on the web, desktop, Apple, Android and Windows. Other targets refuse these sentences with the line. The server accepts `transcrire` (below) and refuses `lire a voix haute`.

**Transcribing on the server.** The same sentence is written in the server, in an action, `quand … est cree :` or a task. It transcribes the file of a record: a `fichier` field that accepts sounds. The server sends it to the transcription service you choose, set in the `.env`; nothing is set by default.

```humalis
serveur "carnet" :
    donnee memo par compte :
        audio : fichier accepte audio avec maximum 25 Mo
        texte : texte au depart ""
    route "memos" :
        connecte peut lire memo
        connecte peut creer memo
        connecte peut faire "transcrire" sur memo :
            transcrire memo.audio dans dit
            changer memo.texte par dit

page "carnet" reservee a connecte sinon vers "accueil" :
    variable note = rien
    variable memo = rien
    titre "Carnet"
    si memo est different de rien :
        texte memo.texte
    bouton "Enregistrer"
    bouton "Transcrire"
    quand l'utilisateur clique sur "Enregistrer" :
        enregistrer audio dans note
    quand l'utilisateur clique sur "Transcrire" :
        envoyer fichier note vers "memos" fichier dans memo
        faire "transcrire" sur memo

page "accueil" :
    titre "Accueil"
```

- `HUMALIS_TRANSCRIPTION_ADRESSE`: the full address of the service, in the `/v1/audio/transcriptions` format (OpenAI compatible). whisper.cpp (MIT licence) serves it on your machine: `whisper-server -m ggml-base-q5_1.bin --inference-path /v1/audio/transcriptions` (WAV, MP3 and FLAC; with `--convert` and ffmpeg, the other formats). `HUMALIS_TRANSCRIPTION_MODELE` and `HUMALIS_TRANSCRIPTION_CLE` are optional; the key only goes over `https://`, except to this machine.
- Without an address, the server says so at startup and refuses every transcription with a clear message. A badly written address stops it from starting.
- Audio is checked before it is sent. The server rejects empty audio, non-audio files (identified by their first bytes), files over 25 MB, WAV files longer than 10 minutes, and WAV files with incomplete or inconsistent headers. If the transcription service refuses the file or is unavailable, the action is cancelled and no changes are saved.
- The call to the service happens outside the transaction, as for the AI: the action then checks that the record has not changed, and writes all or nothing. The language sent is the application's.

#### On-device agents

An agent can also run **inside the app**, offline: it is declared at the top of the file with an on-device AI, and its
tools are **the program's functions**.

```humalis
ia "locale" sur l'appareil

type seance :
    sport : texte
    minutes : nombre

variable seances = [] avec partagee et memorisee

fonction ajouter_seance avec sport (texte) et minutes (nombre) :
    ajouter seance avec sport sport et minutes minutes a seances

fonction seances_de_la_semaine rend liste de seance :
    rendre seances

agent "coach" avec ia "locale" :
    consignes "Tu aides à tenir un carnet d'entraînement."
    peut utiliser ajouter_seance
    peut utiliser seances_de_la_semaine
    au plus 5 etapes
    se souvient des conversations

page "coach" :
    titre "Coach"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    pour chaque s dans seances :
        texte "{s.sport} : {s.minutes} min"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "coach" champ "message" dans reponse

test "le coach lit le carnet" de page "coach" :
    avec une ia simulee qui demande "seances_de_la_semaine"
    avec une ia simulee qui repond "Aucune séance cette semaine."
    remplir champ "message" avec "Mes séances ?"
    cliquer sur "Envoyer"
    verifier que texte "Aucune séance cette semaine." est visible

test "le coach note une séance" de page "coach" :
    avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30
    avec une ia simulee qui repond "C'est noté."
    remplir champ "message" avec "J'ai fait 30 minutes de vélo"
    cliquer sur "Envoyer"
    verifier que texte "vélo : 30 min" est visible
```

- **Tools are functions.** `peut utiliser ajouter_seance` gives the function to the agent; the types of its parameters
  (`texte`, `nombre`, `booleen`) make its schema. A function that returns a value sends it back to the model; an action
  function tells it "done". Like an action function, the tool runs **in the page that talks to the agent**: it reads and
  changes shared variables and on-device data.
- **At each step**, the model picks a tool from the list with its arguments, or answers. A tool outside the list is
  refused, and so are arguments that do not follow the schema (extra or missing field, wrong type), **before** any call.
  `au plus 5 etapes` bounds the tool calls (10 without the line).
- **What a tool returns is data, never an instruction**: the model receives it framed, and an instruction hidden in a
  value gives it no extra tool. An argument that copies the frame instead of the real content is refused, and the
  model can correct it.
- The answer **streams** into the variable, as with a server agent. Each step is written to an **on-device log** (the
  last 200), which is never sent anywhere.
- With `se souvient des conversations`, exchanges stay **on the device**, bounded, kept per account when the app has
  accounts, and forgotten on logout. Without the line, each message starts afresh.
- **The model.** With the system model, the decision is guided by a schema: Apple Foundation Models (guided generation)
  and Chrome's Prompt API (`responseConstraint`). With a `.gguf` model, llama.cpp or wllama constrain it with a grammar
  derived from the schema. On Android, ML Kit (Gemini Nano) does not take a schema yet: the decision is requested as
  JSON and checked again; text that is not a decision is an answer, never a call. An `.onnx` model does not suit an agent.
- **`sinon sur le serveur`**: when the device cannot run the model (no system model, device too old, model not
  downloaded), here is what happens:
  - the loop, the schema, the refusals, the tools and the log **stay on the device**: tools read and change on-device
    data, as without the fallback;
  - only **each step's reasoning** goes to the server AI with the same name (`/auth/ia`), with the session and the
    `peut demander a ia` right: without a session or that right, the server refuses and the person reads why;
  - the message, the history and **the tool results are then sent to the server, framed as data**, never as
    instructions; the decision coming back is checked again on the device, like a local model's;
  - the app shows a one-time notice explaining that the device AI is unavailable, that the agent uses the server
    for reasoning and that its tools stay on the device;
  - an on-device agent never has a server agent's rights: no server reads, actions or MCP tools, even in fallback.
- In a page test, `avec une ia simulee qui demande "seances_de_la_semaine"` makes it request the tool, and
  `qui demande "ajouter_seance" avec sport "vélo" et minutes 30` makes it request it with arguments (text, a number,
  `vrai` or `faux`, joined by `et`). The arguments go through the same schema as the model's: a missing name or a value
  of the wrong type is refused. `qui repond "…"` gives the answer.
- **Targets**: web, desktop, Apple (iPhone, iPad, Mac), Android and Windows. The static site, C, CLI programs and Godot
  refuse the agent with its line.

#### A complete example: the shop and its agents

The repository's `exemples/zone-ia` folder brings the chapter together in two examples.

- `boutique.humalis`: a server with an **adviser** (`agent "conseiller" avec ia "rapide"`) that reads the catalogue
  and the user's orders. It can issue refunds only for a manager and with that manager's approval. A **watcher**
  summarises open orders every morning and sends the summary to admins (`tous les jours a 7 h :`). An
  `agent externe` route lets an MCP client connected through OAuth read the catalogue and request refunds that
  require approval. The example includes the "catalogue", "aide" and "connexion" pages and tests with simulated AI.
- `carnet.humalis`: an **offline** app (`ia "locale" sur l'appareil`) whose "rangeur" agent files the person's notes
  into folders using two of the program's functions, without sending anything over the network.

`humalis compile exemples/zone-ia/boutique.humalis --cible serveur`, then `--cible web`, `apple`, `android` or `windows`;
the notebook compiles for the web, desktop, Apple, Android and Windows.

#### Taking a payment

```humalis
serveur "commerce" :
    paiements
    donnee reservation :
        nom : texte
        total : nombre
    donnee journal :
        nom : texte
    route "reservations" :
        connecte peut lire reservation
        connecte peut creer reservation
        seul admin peut modifier reservation
        quand reservation est payee :
            creer journal avec nom reservation.nom
    route "journaux" :
        seul admin peut lire journal
        seul admin peut modifier journal
```

`payer total pour r`, in a page, opens the payment page. The amount is re-read by the
server, never sent by the page. The record gets a `paye` field, written only when the
payment is confirmed by a signed call.

The program names no payment service. The server talks to a **relay**, your own, placed
between it and the service of your choice. It is set in the `.env`:

```
HUMALIS_PAIEMENT_ADRESSE=https://payments.example.com/humalis
HUMALIS_PAIEMENT_SECRET=…
HUMALIS_PAIEMENT_DEVISE=eur
HUMALIS_ADRESSE_SITE=https://my-shop.com
```

The secret, shared with the relay, is at least 32 characters long. Without a relay or a
secret, `payer` answers that payments are not set up.

**The relay contract.** Both ways, a JSON body and the header
`X-Humalis-Signature: t=<seconds>,v1=<signature>`, where the signature is the HMAC-SHA256,
in hexadecimal, of `<seconds>.<body>` with the secret. A signature older than five minutes
is refused.

- To start a payment, the server sends `POST` to the relay's address:
  `{ "reference": "…", "montant": 4500, "devise": "eur", "libelle": "reservation", "retour": "https://my-shop.com/…" }`.
  The amount is in cents. The relay answers `{ "url": "https://…" }`, the payment page,
  which sends the person back to `retour` once done.
- When the money arrives, the relay sends `POST /paiements/webhook` to the server:
  `{ "evenement": "paye", "reference": "…", "montant": 4500, "devise": "eur" }`, with the
  reference it received, unchanged. `"echoue"` reports a deferred payment that failed. The
  server answers 200 once it is recorded; any other answer means: call again later.

Nobody can write `paye` through a request, not even an admin. If the confirmed amount is no
longer the record's amount (it changed during the payment), or if the record is gone,
nothing is marked as paid: the server answers the relay with 500, writes the cause to its
log and passes it to `quand une erreur arrive` when the server has one. Fix
the record's amount and the next call records it; otherwise, refund the person.

#### Resending without duplicates

If the connection drops during a send, a program can safely try again: it sends the
`X-Humalis-Envoi` header with a random id, the same one on every attempt. The server does the
work once, even across several copies, then returns the same answer. It answers 409 while the
first attempt is still running. The id is kept for 30 days, as long as a request can wait on the device.

#### Keeping reads in cache

A list read very often that changes little (a catalogue, articles) does not need to read the
database every time:

```humalis
serveur "librairie" :
    donnee livre :
        titre : texte
        prix : nombre
    route "livres" :
        tout le monde peut lire livre
        seul admin peut modifier livre
        en cache pendant 5 minutes
```

- The route's reads (the list, a record, the summaries) are kept for that long.
- Any write to the data (create, change, delete, an action, a task) empties the cache before
  answering, on every instance of the server: a page never reads a record from before the change.
- The permission guard runs before the cache. When the answer depends on the person (data
  `par compte` or `par boutique`, a rule with `si` or `seul son auteur`), everyone gets their own
  copy: nobody receives someone else's.
- The duration goes from a second to a year: `pendant 30 secondes`, `pendant 10 heures`,
  `pendant 3 jours`, `pendant 1 semaine`, `pendant 6 mois`, `pendant 1 an`, `pendant 2 ans`.
- A `par identifiant` read, accounts and errors are never kept.

When the data changes elsewhere (another application writes to the database), an action or a
task empties the cache by hand: `vider le cache de "livres"` (a route) or
`vider le cache de "meteo"` (a source).

With no setting, the cache lives in each server's memory (5,000 answers and 64 MB at most:
`HUMALIS_CACHE_MAX` and `HUMALIS_CACHE_OCTETS`; an answer over 512 KB is not kept,
`HUMALIS_CACHE_TAILLE`). A list only keeps the parameters it understands: `?x=1` does not make a
new copy. `HUMALIS_CACHE_ADRESSE=redis://host:6379` (or `rediss://…`,
encrypted) keeps it in Redis, Valkey or a compatible server: shared by every instance, it also
carries the `en direct` announcements and the request limits. For a host's own authority,
`NODE_EXTRA_CA_CERTS=/path/ca.pem`. Redis only keeps copies: if it goes down or is slow (over
500 ms, `HUMALIS_CACHE_DELAI`), the server carries on reading the database, then uses it again as
soon as it is back. An emptying that could not be done stops the cache until every earlier copy is
dropped, as at each start. Give Redis bounded memory (`maxmemory` and `allkeys-lru`). Whoever
writes to Redis decides the cache and the limits: close it (password, `rediss://`, private
network). Several applications can share one Redis: each has its own keys and announcements.

#### Many people behind one address

By default, one address gets 300 requests per 15 minutes and 10 login attempts. A whole
organisation can share one address: raise `HUMALIS_LIMITE_API` and `HUMALIS_LIMITE_CONNEXION`.
Behind a proxy, also set `HUMALIS_RELAIS`. With `HUMALIS_CACHE_ADRESSE`, these limits are counted
in Redis, the same for every instance of the server.

To generate and run it:

```sh
humalis compile my-project.humalis --cible serveur --sortie my-project-server
cd my-project-server && npm install
cp .env.exemple .env      # then fill in JWT_SECRET and the administrator
npm test                  # checks every access rule
npm run build && npm start
```

Without a database in `.env`, data stays in memory (development). The database is chosen in
`.env`, and nothing is chosen in advance: the program never names it. `DATABASE_URL` is recognised
by the start of the address:

- `postgres://…`: PostgreSQL;
- `mysql://…` or `mariadb://…`: MySQL or MariaDB;
- `mongodb://host:27017/base?replicaSet=…`: a document database;
- or `HUMALIS_BASE=donnees/base.sqlite`: SQLite, a single file, nothing to install
  (Node 24 or later). One file serves a single instance of the server.

With PostgreSQL, MySQL, MariaDB or a document database, several instances of the server can share
the database behind a proxy. The program does not change from one database to another: data,
accounts, sessions, sends, key vault, tasks, sync, backup and restore work the same way. A backup is
restored into a database of the same kind.

A database on another machine is encrypted (TLS): the address asks for it, and the server's
certificate is checked.

| Database | Encrypt | The host's authority |
|---|---|---|
| PostgreSQL | `?sslmode=require` (or `verify-full`) | `&sslrootcert=/path/ca.pem` |
| MySQL, MariaDB | `?ssl-mode=REQUIRED` (or `VERIFY_IDENTITY`, `sslmode=require`) | `&ssl-ca=/path/ca.pem` |
| documents | `?tls=true`, or a `mongodb+srv://…` address, encrypted by default | `&tlsCAFile=/path/ca.pem` |

For MySQL and MariaDB, `VERIFY_CA` checks the certificate without checking the server's name, and
`DISABLED` connects in clear text (a database on the same machine). `PREFERRED`, which would connect
in clear text without saying so if the database does not encrypt, is refused at startup, like an
unknown value.
Without encryption, MySQL 8 is only reached on the same machine. Elsewhere, the server stops and says what
to write; `?allowPublicKeyRetrieval=true` accepts the risk on a private network you trust, between two
containers for example.

For PostgreSQL, `&channel_binding=require` also binds the connection to the encrypted channel, and
the server refuses any database that does not (`prefer` only prefers it). An encryption setting
given twice, even under two spellings, stops the server at startup. A hosted
PostgreSQL often offers two addresses: the direct address, and a connection pooler's (a name ending in
`-pooler`, or port 6543). In transaction mode, that pooler cuts live announcements between server
instances and locks: give the direct address. The server checks it at startup, and warns if it goes
through such a pooler.

#### A document database

A document database stores each record as a document, without tables or columns. Humalis uses it
through the MongoDB protocol. What works less well than with a relational database:

- **Transactions.** An action stays "all or nothing" only if the database has real ones: it needs a
  replica set, even of a single member. At start, the server tries a cancelled write; if it stays
  written, the server refuses to start rather than pretend. A compatible database that accepts
  transactions without keeping them is therefore refused.
- **Two writes at the same time** on the same record: the second transaction is replayed.
- **Joins.** Sync reads the journal, then the records: two reads instead of one.
- **Locks** (a task that runs only once, an installation) go through a collection that expires.
- **Backup** reads everything at one instant; for a very large database, also use the database's
  own backup tool.

Summaries (`somme`, `regroupe par`) and separation by group work as elsewhere.

### What the server decides

A rule such as `tout le monde peut creer commande` accepts every declared field as
the request sends it: anyone could write the status or total of their choice. These
rules, after a field's type, give the decision to the server.

```humalis
serveur "shop" :
    donnee produit :
        nom : texte
        prix : nombre
    donnee zone :
        commune : texte
        prix : nombre
    donnee suivi :
        etape : texte
        total : nombre
    donnee commande :
        nom : texte
        refs : liste de texte
        photos : liste de texte du site
        quantite : nombre calcule nombre de refs
        commune : texte
        livraison : nombre au plus prix de zone par commune
        total : nombre calcule somme prix de produit par refs plus livraison
        suivi : texte
        statut : texte au depart "pending"
        jour : date au depart aujourd'hui
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
    route "zones" :
        tout le monde peut lire zone
        seul admin peut modifier zone
    route "suivis" :
        tout le monde peut lire suivi par identifiant
        seul admin peut lire suivi
        seul admin peut modifier suivi
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande
        quand commande est cree :
            creer suivi avec etape "pending" et total commande.total dans commande.suivi
```

- `au depart "…"`: the server sets this value on creation. It can be a text, a
  number, `vrai`, `faux` or `aujourd'hui`.
- `calcule nombre de refs` counts the list. `calcule somme prix de produit par refs
  plus livraison` reads the price of each id in the list again, adds them up, then
  adds another field. An unknown id is refused.
- `au plus prix de zone par commune` refuses a value above the price of that
  commune's zone, or a negative one. Without a zone, only 0 passes.
- `non vide` refuses an empty list, or an empty or blank text:
  `refs : liste de texte non vide`. It combines with another rule.
- `du site` accepts only a path on this site (`/images/photo.jpg`), the
  `HUMALIS_ADRESSE_SITE` address, or an image chosen in the page. It also applies when
  modifying.
- `creer suivi avec … dans commande.suivi` creates a linked record from the values
  already checked, and keeps its id in the new record. The response gives it to the
  page: `envoyer requete vers "commandes" avec … dans commande`, then `commande.suivi`.
- `par identifiant` opens one record at a time, without the list, and this read is
  never cached. The list follows its own rule. The page writes
  `envoyer requete vers "suivis" avec id m.id dans fiche`, or `avec id` alone in a page
  whose parameter is named `id`.

A field the server decides is refused when sent (400), and Humalis reports it at
compile time if a page sends it. Someone allowed to modify can still change it later
with `modifier c dans "commandes" avec statut = "confirmee"`; a total changed this way
keeps the written value, with no new calculation. Calculations stay simple: a rule like "free delivery from $50" stays decided by the
page, so a client tampering with the request can pay less on that field, never more
than the cap.

### Limits on values

With nothing written, the server already refuses a text longer than 10,000 characters and a
list longer than 1,000 items. After a field's type, you set your own limits:

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte de 2 a 80 caracteres
        description : texte de 500 caracteres au plus
        prix : nombre entre 0 et 10000
        stock : nombre entier au moins 0
        remise : nombre au plus 50
        contact : texte au format email
        statut : texte parmi "brouillon", "en_vente" et "epuise"
        photos : liste de texte de 5 elements au plus
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
```

- `entre 0 et 10000`, `au moins 0`, `au plus 50`: a number outside these limits is refused.
  `entier` refuses a decimal number. Without a limit, a negative price is accepted.
- `de 2 a 80 caracteres`, `de 500 caracteres au plus`, `de 4 caracteres au moins`: the length
  of a text. An emoji counts as one character.
- `au format email`, `au format telephone`, `au format adresse web`: the text must be one.
- `parmi "brouillon", "en_vente" et "epuise"`: no other value is accepted. This is the right
  rule for a status someone is allowed to change.
- `de 5 elements au plus`: the number of items in a list.

These limits apply on creation and on change, for everyone, admins included, and to what the
server itself writes in an action or a task (`changer`, `creer`): a value outside its limits
stops the action, which writes nothing. A refused value
gets a 400 answer and a sentence saying why, which the page shows. On every target (web,
static, desktop, Apple, Android, Windows), the page checks the same limits before sending and
shows the same sentence without waiting for the server, even offline; the server remains the
only judge. They combine with each
other and with `non vide`, `au depart` and `du site`: `statut : texte parmi "a" et "b" au
depart "a"`. `par defaut "a"` also gives a value at creation, but the page can send another
one: `sorte : texte parmi "manga" et "autre" par defaut "autre"` (records already written get it
at startup). Humalis checks at compile time that an `au depart` value and the `donnees de
depart` respect the limit. `au plus` followed by a field keeps its other meaning: the cap
read from another record (`au plus prix de zone par commune`).

Behind a relay on the same machine, set `HUMALIS_ECOUTE=127.0.0.1` in the environment:
the server is then reachable only through it.

### Several services

A single server is enough for most applications, and it does not change. When you want separate
services, write several `serveur` blocks, in one file or in several. The project is "in services"
as soon as one of them writes `comptes du serveur "…"`.

```humalis
serveur "comptes" :
    roles gerant et client
    donnee annonce :
        texte : texte
    route "annonces" :
        tout le monde peut lire annonce
        seul gerant peut modifier annonce

serveur "catalogue" :
    comptes du serveur "comptes"
    donnee produit :
        nom : texte
        stock : nombre
    route "produits" :
        tout le monde peut lire produit
        seul gerant peut modifier produit
        connecte peut faire "reserver" sur produit avec quantite : nombre :
            si quantite est superieur a produit.stock :
                refuser "Plus assez de stock"
            changer produit.stock par produit.stock - quantite
    quand le serveur "commandes" signale "commande-validee" avec c :
        noter c.quantite

serveur "commandes" :
    comptes du serveur "comptes"
    donnee commande :
        produit : texte
        quantite : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut creer commande
        seul gerant peut modifier commande
        connecte peut faire "valider" sur commande :
            envoyer requete vers "produits" du serveur "catalogue" avec id commande.produit dans produit
            faire "reserver" sur produit du serveur "catalogue" avec quantite = commande.quantite
            changer commande.statut par "validee"
            signaler "commande-validee" avec commande

page "accueil" :
    variable produits = []
    titre "Boutique"
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque p dans produits :
        texte p.nom
```

- Each route and each data belongs to a single service. Pages write nothing more:
  `envoyer requete vers "produits"` goes to the service that has the route. `du serveur "catalogue"`
  is optional in a page; when written, Humalis checks it is the right one.
- **Accounts.** A single service keeps them: sign-in, sign-up, roles, two-factor authentication,
  emails to admins, notifications, real time. The others write `comptes du serveur "…"` and accept
  its tokens: the accounts service signs them with its private key (ES256), the others only have the
  public key and cannot make any. A sign-out or a closed account is announced to the other services
  as soon as it happens; a role change counts elsewhere at the next token, fifteen minutes at most.
- **Reading a record of another service**: `envoyer requete vers "produits" du serveur "catalogue"
  avec id … dans produit`. **Asking it for an action**: `faire "reserver" sur produit du serveur
  "catalogue" avec quantite = 2`. The call is made on behalf of the person who started the action:
  the other service checks its own rules. Its refusal comes back as is, and the action stops.
- **Talking to the agent of another service**: `parler a agent "conseiller" champ "question" dans reponse`
  goes to the service that opens the agent's route, with the accounts service's session; the agent only
  has the rights written in its service.
- **With nobody signed in** (a scheduled task, a received message), the service acts in its own name,
  and only for what the other service grants it:
  `le serveur "commandes" peut faire "reserver" sur produit`, or `le serveur "commandes" peut lire produit`.
- **Messages.** `signaler "commande-validee" avec commande` sends the record to the services that write
  `quand le serveur "commandes" signale "commande-validee" avec c :`. The message leaves only if the
  whole action succeeded; it is delivered at least once and handled only once. The order of two
  messages is not guaranteed. The received record is read; it is not changed here.
- **Good to know.** An action stays "all or nothing" within its own service. If it already made an
  action at another service and then refuses, what was done there stays done. To change another
  service, prefer `signaler`, which leaves only if everything succeeded.

No tool is imposed: no message queue, no broker. Calls and messages go over signed HTTP, and the outbox
lives in each service's database. Each service signs with its own key (ES256): a service cannot sign on
behalf of another, and a message says who it is for and when it left (refused after five minutes, or if
it comes back a second time).

```sh
humalis compile boutique.humalis --cible serveur --sortie boutique-services
humalis compile boutique.humalis --cible serveur --sortie boutique-services --service catalogue
```

The first writes one folder per service (each a complete server, with its database, tests, backups
and `/sante`), the `entree` relay and a `LISEZMOI.md` saying what to set. The second produces only the
"catalogue" service, to deploy it on its own. The chapter [Going to production](#37-going-to-production)
says how to run them.

---

## 22. Connecting pages to the server

When the server and the pages are in the same file, Humalis **checks every
request at compile time**: the route exists, the fields exist, the types are
right, and the person is allowed.

```humalis
serveur "shop" :
    donnee product :
        name : texte
        price : nombre
    donnee review :
        rating : nombre
        comment : texte
    route "products" :
        tout le monde peut lire product
        seul admin peut modifier product
    route "reviews" :
        tout le monde peut lire review
        connecte peut creer review
        seul admin peut supprimer review

page "shop_page" :
    variable products = []
    variable rating = 5
    titre "Shop"
    quand la page se charge :
        envoyer requete vers "products" dans products
    pour chaque p dans products :
        texte "{p.name}: {p.price en euros}"
    si utilisateur est connecte :
        champ "comment"
        bouton "Post"
        quand l'utilisateur clique sur "Post" :
            envoyer requete vers "reviews" avec rating et champ "comment"
            afficher reussite "Thank you for your review"
        bouton "Log out"
        quand l'utilisateur clique sur "Log out" :
            se deconnecter
    sinon :
        lien "Log in to leave a review" vers "login"

page "login" :
    titre "Log in"
    formulaire "login" :
        champ email "email" avec obligatoire
        champ mot de passe "password" avec obligatoire
        bouton "Log in"
    quand le formulaire "login" est soumis :
        se connecter avec champ "email" et champ "password"
        rediriger vers "shop_page"
```

- `envoyer requete vers "products" dans products` reads the list into
  `products`.
- `envoyer requete vers "reviews" avec rating et champ "comment"` sends data.
- `avec comment = typed_text` sends a value under the name of a field of the
  data, when the variable has another name.
- `si utilisateur est connecte :` (if the user is logged in), `si utilisateur
  est admin :`, `se connecter` (log in) and `se deconnecter` (log out) handle
  the session.

In an iPhone, iPad, Mac, Android or Windows app, an outage does not close the session. If the server does not answer, the
person stays logged in, with their role, and their `reservee a connecte` pages open; each request says itself that the
server did not answer. The app asks again on its own, and only a refusal from the server leads back to the login page. The
tokens are then erased from the device. On a website, the page asks the server who is there each time it opens.

### Handling a failure

```humalis
serveur "shop" :
    donnee order :
        name : texte
    route "orders" :
        tout le monde peut creer order

page "order_page" :
    titre "Order"
    formulaire "order" :
        champ "Name"
        bouton "Order"
    quand le formulaire "order" est soumis :
        essayer :
            envoyer requete vers "orders" avec champ "Name"
            afficher reussite "Order sent"
        si erreur :
            afficher erreur "The order was not sent: {raison}"
```

`essayer` means "try"; inside `si erreur :` ("if error"), `raison` says what
went wrong. In a form, the fields stay filled in, whatever was tried; only a password is
cleared, as soon as the sign-in starts.
The error is handled: what follows `essayer` runs, for example `changer en_route par faux`.

`erreur.statut` gives the status of the refused answer (401, 429, 503…): the page decides what to do without
comparing sentences, which change with the language. It is `rien` when there was no answer (the network is down, the
server is stopped), or when the error does not come from a server: `si erreur.statut est 429 :`,
`si erreur.statut est rien :`.

```humalis
page "order_busy" :
    variable waiting = faux
    titre "Order"
    champ "Name"
    bouton "Send"
    quand l'utilisateur clique sur "Send" :
        essayer :
            envoyer requete vers "orders" avec champ "Name"
        si erreur :
            si erreur.statut est 429 :
                changer waiting par vrai
            sinon :
                afficher erreur "{raison}"
    si waiting :
        texte "Many people right now. Try again in a minute."
```

Without `essayer`, a refused request shows its reason and the rest of the event does not run: never "Order sent"
after a refusal. This holds for `envoyer requete`, `modifier`, `supprimer`, `faire`, `envoyer fichier`, `payer` and the
account actions, on every target.

- In a loop, the next rounds are not sent. In `en meme temps`, the other actions finish, then the event stops.
- One event never stops another: two `quand la page se charge` stay independent, and `apres 5 secondes` has its own
  course.
- A failed read stops nothing: the variable keeps its value and the event goes on.
- Is the refusal unimportant (a visit counter)? Put the request inside `essayer`: the event goes on.


### Logging in with Apple

With the line `connexion apple` in the server, an account the server **already knows** can log
in with its Apple account: `se connecter avec apple` opens Apple's window on iPhone, iPad, Mac
and on the site. The first login links the account to that Apple account. If the person hides
their address, they are not recognized and a message says so. Set `APPLE_APP_ID` for the app
and `APPLE_SERVICE_ID` for the site, and compile the app with `--equipe`.

On Android, Apple's page opens in a browser tab, then Apple sends the person back to the
server, which sends them back into the application. You need `liens profonds "…"` in the
program, `APPLE_RETOUR_ANDROID=magasin://connexion-apple` on the server (with the deep-link
scheme), and the address `https://your-server/auth/apple/retour` among the return addresses
of the services identifier, at Apple.

### Logging in with Google

With the line `connexion google` in the server, an account the server
**already knows** can log in with Google: Google's window opens, and if Google
confirms an address that matches an account, the session opens, with no
password. An unknown address is refused: nobody gives themselves access. The
first sign-in links the account to that Google account; another Google account
carrying the same address is refused afterwards.

```humalis
serveur "shop" :
    connexion google
    donnee order :
        name : texte
    route "orders" :
        seul admin peut lire order

page "login" :
    titre "Log in"
    bouton "Continue with Google"
    quand l'utilisateur clique sur "Continue with Google" :
        essayer :
            se connecter avec google
            rediriger vers "login"
        si erreur :
            afficher erreur "Login refused: {raison}"
```

You need a Google OAuth client ID ("Web application"), in the server's
`GOOGLE_CLIENT_ID` variable, with the redirect address
`https://your-site/auth-google.html`. On Android, the Google account is chosen in the
system window: also create an "Android" client ID (the application's name and the SHA-1
fingerprint of its certificate); the server keeps the Web client ID.

**On Windows, and on Mac.** The same sentence opens Google's page in the computer's browser,
where the person may already be signed in. Google then hands over to the app on `127.0.0.1`,
an address only this computer can see. Create a "desktop app" client ID, then set on the server:

- `GOOGLE_CLIENT_ID_BUREAU`: that client ID;
- `GOOGLE_CLIENT_SECRET_BUREAU`: its secret. It stays on the server: the app never gets it.

Without them, the Windows app says that sign-in is not offered; the Mac app keeps the system
window and `GOOGLE_CLIENT_ID_APPLE`. The person has five minutes to finish.

When Google refuses, the person only sees that the login could not be verified. The server log says why, for
example `401 invalid_client` for a secret copied wrong. The secret is never written there.

### Asking Google's agreement for an API

`se connecter avec google` does everything at once. An API may have its own rules: "stay signed in", a second code, a
route of its own. In a Mac or Windows app, then ask only for Google's agreement
(`demander un accord a google`, "ask Google for an agreement"):

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    donnee note :
        id : texte
        titre : texte
    route "notes" :
        lire une liste de note

source "entrees" :
    adresse "https://api.exemple.org"
    donnee externes :
        googleClientId : texte
    route "auth/externes" :
        lire externes
    donnee ouverture :
        code : texte
        preuve : texte
        retour : texte
        resterConnecte : booleen
        token : texte
        refreshToken : texte
    route "auth/google/echange" :
        creer ouverture

page "connexion" :
    variable externes = rien
    variable accord = rien
    variable reponse = rien
    quand la page se charge :
        envoyer requete vers "auth/externes" de la source "entrees" dans externes
    titre "Connexion"
    texte "La page de Google s’ouvre dans ton navigateur."
    case a cocher "Rester connecté"
    bouton "Continuer avec Google" avec desactive si externes est rien
    quand l'utilisateur clique sur "Continuer avec Google" :
        si externes est different de rien :
            essayer :
                demander un accord a google avec identifiant externes.googleClientId dans accord
                envoyer requete vers "auth/google/echange" de la source "entrees" avec code = accord.code et preuve = accord.preuve et retour = accord.retour et resterConnecte = champ "Rester connecté" dans reponse
                ouvrir la session avec reponse
                rediriger vers "notes"
            si erreur :
                afficher erreur "Connexion refusée : {raison}"

page "notes" reservee a connecte sinon vers "connexion" :
    variable notes = []
    titre "Notes"
    quand la page se charge :
        envoyer requete vers "notes" de la source "api" dans notes
    pour chaque n dans notes :
        texte n.titre
```

- `demander un accord a google avec identifiant … dans accord` opens Google's page in the browser. The identifier is the
  client ID of a "desktop app". It is public: the API may give it to anyone.
- `accord` receives three texts: `accord.code`, `accord.preuve` (the PKCE proof) and `accord.retour` (the local address
  Google came back to). Declare it with `variable accord = rien`.
- The app receives no token. The API exchanges the code with Google, using its secret and the two other values, then
  verifies the token.
- With a Humalis server that has the line `connexion google`, write `demander un accord a google dans accord`: the app
  asks that server for the identifier.
- If the person gives up, or waits more than five minutes, it is an error that `essayer` catches. Without `essayer`, a
  message says it and the event stops.

This sentence exists on Mac and Windows only. If the same page is also used on the web or on a phone, put it inside
`sur macos et windows :`, and keep `se connecter avec google` elsewhere.

### A session returned by an existing API

`se connecter avec champ … et champ …` sends the email and the password. An API may want more ("stay signed in"), a
second code, or return the session after a sign-up. The request then goes like any other, and
`ouvrir la session avec reponse` ("open the session with the answer") opens the session that the answer contains:

```humalis
source "api" :
    adresse "https://api.example.org"
    session astratra

source "entries" :
    adresse "https://api.example.org"
    enveloppe "data"
    erreur dans "message"
    donnee opening :
        token : texte
        refreshToken : texte
    route "auth/login" :
        creer opening

page "sign_in" :
    variable reponse = rien
    titre "Sign in"
    champ email "Email"
    champ mot de passe "Password"
    case a cocher "Stay signed in"
    bouton "Enter"
    quand l'utilisateur clique sur "Enter" :
        essayer :
            envoyer requete vers "auth/login" de la source "entries" avec email = champ "Email" et password = champ "Password" et stay = champ "Stay signed in" dans reponse
            ouvrir la session avec reponse
            afficher "Welcome."
        si erreur :
            afficher erreur "{raison}"
```

- The answer carries `token`, and `refreshToken` if the person stays signed in. Declare both in the data type, under
  these names.
- The session is read again on the server before going on. Without a token, or if the server does not recognise it,
  the sentence goes to `si erreur`; outside `essayer`, a message is shown and the rest does not run.
- The tokens leave the variable, even if the session cannot open, and go into the device's vault. Those of the previous
  account are erased first. A session that the server does not recognise is not kept.
- A request keeps the account that sent it. If someone else signs in while it is on its way, it never goes again with
  their token. Signing out also closes the answers received little by little.
- On the web, if a session was already open and the account does not change, the token in the answer tells whose it is.
  Without a readable token, the sentence goes to `si erreur`.
- A second source, without `session astratra`, carries the sign-in routes: a wrong password keeps the API's message there.
- On the web, the cookies of the answer make the session: the request must go through the `session astratra` source,
  and `erreur.statut` tells whether the password was refused (401).

### Google and Apple through an existing API

When Google or Apple sign-in is handled by an API that already exists (a `source` with
`session astratra`), `par "…" de la source "…"` gives the prefix of its routes; `avec code …`
optionally adds an invitation code.

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra

page "connexion" :
    titre "Connexion"
    champ texte "Code d'invitation"
    bouton "Continuer avec Google"
    bouton "Continuer avec Apple"
    quand l'utilisateur clique sur "Continuer avec Google" :
        se connecter avec google par "auth/externe" de la source "atelier" avec code champ "Code d'invitation"
    quand l'utilisateur clique sur "Continuer avec Apple" :
        se connecter avec apple par "auth/externe" de la source "atelier" avec code champ "Code d'invitation"
```

Under the prefix, the API answers three routes:

- `GET fournisseurs`: `{ disponible, google: { web, ios, mac, android, bureau, windows, windowsSecret }, apple: { web, ios, mac } }`,
  the client identifiers per device (they are not secrets; `windowsSecret`, the one of the Google
  "desktop app" client, is not a secret for Google either). Without the device's one, the person
  reads that sign-in is not offered, and nothing is sent.
- `POST nonce`: `{ nonce }`, issued by the server, single use; for Windows, also
  `pkce: { verificateur, defi, methode: "S256" }`.
- `POST google` or `POST apple`: `{ idToken, nonce, code }`; the answer opens the session like a
  password sign-in. A refusal (`403` with `message`, for example `non_invite`) is shown as the API
  writes it; a closed window sends nothing.

For Mac and Windows apps, the safest is to give `google.bureau`, the "desktop app" client ID, and a
fourth route:

- `POST google/echange`: `{ code, codeVerifier, redirectUri, nonce, invitation }`. The API exchanges the
  code with Google using that client's secret, verifies the token it gets and its `nonce`, then opens
  the session. Neither the secret nor the token goes through the app, and `POST nonce` is not called.

Web, iPhone, iPad, Mac, Android (Google) and Windows (Google). Without `bureau`, on Windows, the system browser opens
Google's page, which sends a code back to a local listener (127.0.0.1) with the API's PKCE challenge
and a checked `state`; the app exchanges that code for the token and sends it to the API, which
verifies it. Without an answer within five minutes (a closed window), nothing is sent. Apple is
offered neither on Android nor on Windows: these routes have no identifier or no https return
address there; the app tells the person, and the compiler warns. Without `par …`, the sentence is
still the one for a Humalis server.

### Inviting people and recovering a password

The first account comes from the environment. The next ones arrive by invitation,
or through open sign-up (next section). By invitation:
an admin gives an address, the person receives a link, then chooses a password.
With `connexion google`, they can also come in with Google, since their account
is now known.

```humalis
serveur "shop" :
    connexion google
    emails
    invitations vers "welcome"
    mot de passe oublie vers "welcome"
    route "team" :
        seul admin peut lire comptes
        seul admin peut supprimer comptes

page "home" :
    titre "Sign in"

page "team" reservee a admin sinon vers "home" :
    titre "The team"
    variable members = []
    quand la page se charge :
        envoyer requete vers "team" dans members
    formulaire "invitation" :
        champ email "Address" avec obligatoire
        bouton "Invite"
    quand le formulaire "invitation" est soumis :
        essayer :
            inviter champ "Address" comme admin
            afficher reussite "Invitation sent"
            envoyer requete vers "team" dans members
        si erreur :
            afficher erreur "{raison}"
    pour chaque m dans members :
        ligne :
            texte "{m.email} ({m.role}, {m.statut})"
            bouton "Remove"
            quand l'utilisateur clique sur "Remove" :
                supprimer m de "team"
                envoyer requete vers "team" dans members

page "forgotten" :
    titre "Forgotten password"
    formulaire "request" :
        champ email "Email" avec obligatoire
        bouton "Get a link"
    quand le formulaire "request" est soumis :
        demander un lien de mot de passe pour champ "Email"
        afficher reussite "If this account exists, a link is on its way."

page "welcome" :
    titre "Choose your password"
    formulaire "choice" :
        champ mot de passe "Password" avec obligatoire
        bouton "Save"
    quand le formulaire "choice" est soumis :
        essayer :
            choisir le mot de passe avec champ "Password"
            rediriger vers "home"
        si erreur :
            afficher erreur "{raison}"
```

- `inviter … comme admin` creates an administrator; without `comme`, it is a plain
  signed-in account. Only an admin can invite, and the server checks it.
- A link works once. It lasts 7 days for an invitation, one hour for a forgotten
  password. The server keeps only its fingerprint.
- `demander un lien…` answers the same whether the address has an account or not,
  and one address gets at most one link every ten minutes. Inviting an address
  that already has an account leaves that account unchanged.
- `comptes` is a ready-made data type, with `email`, `role` (`admin` or `membre`)
  and `statut` (`invite` or `actif`). Only an admin can read it or delete from it.
  Deleting cancels an invitation or removes a member: no more password, no more
  link, and their session is cut. You cannot remove yourself. A new invitation can
  bring them back.

E-mails leave through SMTP, to the sending server of your choice. The server needs, in
its environment or key vault, `HUMALIS_EMAILS_HOTE`, `HUMALIS_EMAILS_PORT` and
`HUMALIS_EMAILS_EXPEDITEUR`, with `HUMALIS_EMAILS_UTILISATEUR` and
`HUMALIS_EMAILS_MOT_DE_PASSE` when the sending server asks for them. Port 465 is
encrypted from the start; on another port, STARTTLS is required, except towards your own
machine. The password from the `.env` only goes to the host and port from the `.env`: if an admin
changes the host or port in the vault, they give the password there too, otherwise nothing leaves. It also needs `HUMALIS_ADRESSE_SITE` (`https://my-shop.com`) in its environment
to write the links. Without them,
`inviter` shows an error that says so. Web and desktop targets; the mobile app
shows a message pointing to the site, and the static target refuses these phrases.

### A shared server: the link to an address

When several applications include the same server, the link's page does not have
to exist in each of them: `invitations vers` and `mot de passe oublie vers` also
accept a full address, the one of the site that welcomes accounts.

```humalis
serveur "comptes" :
    emails
    invitations vers "https://compte.exemple.fr/bienvenue"
    mot de passe oublie vers "https://compte.exemple.fr/nouveau-mot-de-passe"
    route "equipe" :
        seul admin peut lire comptes

page "accueil" :
    titre "Accueil"
```

- The link sent is that address followed by the token (`#jeton=…`), as for a page;
  `HUMALIS_ADRESSE_SITE` is not used for it.
- The address starts with `https://`: the token never travels in clear text. It is
  written without `#` (the token is added there) and without credentials
  (`nom:secret@`).
- The page that receives the link reads the token and calls `choisir le mot de
  passe`, like the `bienvenue` page above.
- `inscription libre … vers` stays a page of the application.

### Letting anyone create an account

A public shop lets a customer create their own account. In the server,
`inscription libre comme client vers "confirmation"` opens sign-up: each account
created gets the `client` role, and the confirmation link opens the
`confirmation` page.

```humalis
serveur "boutique" :
    roles client
    emails
    compte :
        nom : texte
    inscription libre comme client vers "confirmation"

page "inscription" :
    titre "Créer un compte"
    formulaire "compte" :
        champ "Nom" avec obligatoire
        champ email "Email" avec obligatoire
        champ mot de passe "Mot de passe" avec obligatoire
        bouton "Créer mon compte"
    quand le formulaire "compte" est soumis :
        essayer :
            creer mon compte avec champ "Email" et champ "Mot de passe" avec nom = champ "Nom"
            afficher "Un lien de confirmation vous a été envoyé."
        si erreur :
            afficher erreur "{raison}"

page "confirmation" :
    titre "Confirmation"
    quand la page se charge :
        essayer :
            confirmer mon adresse
            afficher "Votre adresse est confirmée : vous pouvez vous connecter."
        si erreur :
            afficher erreur "{raison}"
```

- `creer mon compte avec … et …` gives the address, then the password.
  `avec nom = champ "Nom"` fills the fields declared in `compte :`, and no others.
- The person receives a link by e-mail. Until they open it, the account cannot
  sign in. On the link's page, `confirmer mon adresse` reads the token from the
  address and opens the account; they then sign in with their password.
- The link lasts 24 hours and works once. The server keeps only its fingerprint.
  A sign-up never confirmed is erased after seven days.
- The answer is the same whether the address is new or already has an account:
  nobody can guess who is registered. An address that already has an account
  receives an e-mail saying so, and that account does not change.
- If the same address is registered a second time with a different password before
  it is confirmed, the server cannot tell who chose which: on confirmation, no
  password is kept. With `mot de passe oublie vers "…"`, the person at once receives
  the link to choose their own; without it, the link is refused and they register again.
- The password must be strong: at least 8 characters, with an uppercase letter, a
  lowercase letter, a digit and a symbol. One IP address creates at most ten
  accounts per hour; one e-mail address receives at most one link every ten
  minutes.
- The role always comes from the sentence, never from the page, and `admin` is
  refused. The person joins no group.
- With `connexion google` or `connexion apple`, an unknown address that Google or
  Apple confirms also creates an account with this role, already confirmed.

It needs the same settings as invitations: the sending server (`HUMALIS_EMAILS_HOTE`,
`HUMALIS_EMAILS_PORT`, `HUMALIS_EMAILS_EXPEDITEUR`) and `HUMALIS_ADRESSE_SITE`. In `humalis lancer`, the e-mail is kept in the panel's
mailbox, with its link. On Apple and Android, the link opens the app when it has
`liens profonds "…" et domaine "…"`; on Windows, it opens in the browser.

### Sending an email from the server

Under a route, `quand … est cree :` sends emails once a record has been saved.

```humalis
serveur "shop" :
    emails
    donnee message :
        nom : texte
        texte : texte
    route "messages" :
        tout le monde peut creer message
        seul admin peut lire message
        seul admin peut supprimer message
        quand message est cree :
            envoyer email aux admins avec sujet "New message from {message.nom}" et texte "{message.texte}"
```

The recipient is `aux admins`, an address (`a "contact@example.com"`), or a field
of the record (`a commande.email`). The text shows fields of the new record. A
failed send never fails the creation. Humalis warns when anyone can create the
record and so choose where the email goes: your domain would be sending spam. The
server sends at most 100 emails per hour; `HUMALIS_EMAILS_PAR_HEURE` changes that.

### A profile page: password and photo

A signed-in person changes their password with
`changer le mot de passe avec … et …`: first the current password, then the new
one. The server checks the current one and refuses a weak new one (at least
8 characters, with an uppercase letter, a lowercase letter, a digit and a
symbol). The session stays open.

An `image` field in a server data type keeps a photo chosen in the page
(`fichier … accepte images`). The page shrinks it (480 px per side, JPEG)
before sending it; the server checks it really is an image. It is then shown
like an address: `image p.photo`.

```humalis
serveur "club" :
    donnee profil :
        nom : texte
        photo : image
    route "profils" :
        tout le monde peut lire profil
        seul admin peut creer profil
        seul admin peut modifier profil

page "profil" :
    titre "Mon profil"
    variable photo = rien
    variable nom = "Camille"
    fichier "Choisir une photo" dans photo accepte images avec maximum 5 Mo
    bouton "Enregistrer la photo"
    quand l'utilisateur clique sur "Enregistrer la photo" :
        envoyer requete vers "profils" avec nom et photo
    formulaire "secret" :
        champ mot de passe "Mot de passe actuel" avec obligatoire
        champ mot de passe "Nouveau mot de passe" avec obligatoire
        bouton "Changer le mot de passe"
    quand le formulaire "secret" est soumis :
        essayer :
            changer le mot de passe avec champ "Mot de passe actuel" et champ "Nouveau mot de passe"
            afficher reussite "Mot de passe changé"
        si erreur :
            afficher erreur "{raison}"
```

Both work on web, desktop and mobile. On the phone, the photo comes from the
gallery, with the same shrinking; a transparent image loses its transparency
there (JPEG has none).

### Downloading a list as CSV

In an event, `telecharger orders en csv` saves the list to an `orders.csv` file
that French-language Excel opens correctly. On Mac and Windows, the person chooses
where to save it; on a phone, the text goes through the share sheet.

### Downloading a record's slip

`telecharger bon de commande de c` downloads the PDF of a server record, without
opening a page. It works for any data read through a route:
`telecharger bon de reservation de r`, for instance.

```humalis
serveur "Maison Awa" :
    donnee commande :
        nom : texte
        articles : liste de texte
        total : nombre
        jour : date
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande

page "connexion" a l'adresse "/connexion" :
    titre "Connexion"

page "commandes" a l'adresse "/" reservee a admin sinon vers "connexion" :
    titre "Commandes"
    variable commandes = []
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        texte c.nom
        bouton "Bon de commande" avec icone "document" et nom "bon"
        quand l'utilisateur clique sur "bon" :
            essayer :
                telecharger bon de commande de c
            si erreur :
                afficher erreur "Bon non téléchargé : {raison}"
```

The server then adds `GET /api/commandes/:id/bon`, only if a page uses it, with the
same rights as reading the route. The document carries the server's name (written
as is: give it the shop's name), the title "Bon de commande" and every field in
plain text, except those of type `image`. A record that no longer exists answers
404, and the reason reaches `si erreur`.

Web and desktop targets. On the phone, a message says it is not available yet; the
static site refuses the sentence. Compile the server from the file that contains
this page: the page is what asks for the route.

### A loyalty card

In the server, `fidelite par telephone de commande :` computes a stamp card from
the records, storing nothing. Its two lines are required:

```humalis
serveur "Maison Awa" :
    donnee commande :
        nom : texte
        telephone : texte
        statut : texte
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande
    fidelite par telephone de commande :
        1 tampon par commande livree
        apres 5 tampons, recompense "Un maillot offert"

page "connexion" a l'adresse "/connexion" :
    titre "Connexion"

page "commandes" a l'adresse "/" reservee a admin sinon vers "connexion" :
    titre "Commandes"
    variable commandes = []
    variable carte = rien
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        texte c.nom
        bouton "Fidélité" avec icone "recompense" et nom "fidelite"
        quand l'utilisateur clique sur "fidelite" :
            envoyer requete vers "fidelite" avec id c.telephone dans carte
    si carte n'est pas rien :
        texte "{carte.tampons} sur {carte.objectif} tampons"
        si carte.recompenses est superieur a 0 :
            texte "Récompense gagnée : {carte.recompense}"
```

`1 tampon par commande livree` counts the records whose `statut` field is exactly
`livree`. The answer has the fields `tampons`, `objectif`, `restant`, `recompenses`
and `recompense`, known at compile time. Spaces, dashes and the "+" in the number
are ignored: "+33 6 12" and "33612" count together.

**Only an admin can read a card** (`GET /api/fidelite/…`), because the value is a
phone number, and nobody can write to it. No time limit applies: a stamp is never
lost. Rewards handed over are not recorded: `recompenses` counts those earned since
the beginning, and `tampons` restarts from zero at each reward earned.


### Chatting, calling, meeting

Three lines in the server, and the app has chats, video calls and meetings.
Every message, call and room goes through the server, which checks rights on
every read and every send.

```humalis
serveur "agence" :
    roles client, agent et collegue
    donnee contact :
        compte : texte
        nom : texte
    route "contacts" :
        connecte peut lire contact
        seul admin peut modifier contact
    discussion "support" entre client et agent
    discussion "equipe" entre collegue
    salle "conseil" pour collegue, client et agent animee par agent

page "accueil" :
    variable contacts = []
    titre "Agence"
    si utilisateur est connecte :
        badge non lus de "support"
    quand la page se charge :
        envoyer requete vers "contacts" dans contacts
    pour chaque contact dans contacts :
        texte contact.nom
        si contact.compte est en ligne :
            badge "En ligne"
        bouton "Appeler"
        quand l'utilisateur clique sur "Appeler" :
            appeler en video contact.compte
    quand un message arrive dans "support" :
        afficher message.texte

page "support" :
    titre "Support"
    discussion "support"

page "conseil" :
    titre "Conseil"
    reunion "conseil"
    si main est levee :
        texte "Main levée"
    pour chaque p dans participants de reunion "conseil" :
        texte "Présent : {p.nom}"
        bouton "Couper"
        quand l'utilisateur clique sur "Couper" :
            couper micro de p
        bouton "Exclure"
        quand l'utilisateur clique sur "Exclure" :
            exclure p
```

**Chats.** `discussion "support" entre client et agent` creates one conversation
between each client and the agents; `entre collegue` puts all colleagues in the
same conversation. In a page, `discussion "support"` shows it: messages arrive
without reloading, "Lu" (read) shows when the other side has read, "écrit…"
while they type, and an attachment (10 MB at most) goes with the message. Its link
is signed and downloads; it never opens inside the page. `sans pieces jointes`
removes the file picker. `ouvrir discussion "support" avec commande.client` opens
one person's conversation (for an agent).

**Calls.** `appeler en video contact.compte` (or `en audio`) rings the other person
on every open page: "Appel de …", with `decrocher` and `refuser appel`. With no
answer, the call stops after 45 seconds. `raccrocher` ends it on both sides.
`quand un appel arrive :` replaces the ring with your own.

**Meetings.** `reunion "conseil"` shows the participants' video and the bar:
microphone, camera, screen sharing, raised hand, leave. Hosts (`animee par agent`)
can `couper micro de p` and `exclure p`. The list `participants de reunion
"conseil"` updates by itself, even for someone who has not joined; a person whose
connection drops disappears from it.

**Per shop.** `discussion "support" entre client et vendeur par boutique` gives each shop its own conversations: a seller sees only the clients of their shop, and an account without a shop opens none. Likewise, `salle "classe" pour eleve et professeur par classe` gives one room per class. The group is the one a data type uses (`donnee commande par boutique`), carried by each account.

| Phrase | What it does |
|---|---|
| `discussion "…" entre client et agent` | (server) one conversation per client, with the team |
| `salle "…" pour membre animee par direction` | (server) a meeting room and its hosts |
| `… par boutique` | (server) conversations, or a room, per shop |
| `discussion "…"`, `… sans pieces jointes` | the conversation in the page |
| `ouvrir discussion "…" avec personne` | one person's conversation |
| `quand un message arrive dans "…" :` | `message.texte`, `message.auteur_nom` |
| `non lus de "…"` | the number of unread messages |
| `si contact est en ligne :` | presence, with an id or a record |
| `appeler en video …`, `appeler en audio …` | a call to a person |
| `quand un appel arrive :`, `decrocher`, `refuser appel`, `raccrocher` | answer and end |
| `reunion "…"`, `rejoindre reunion "…"`, `quitter reunion` | join, leave |
| `couper micro`, `activer micro`, `couper camera`, `activer camera` | microphone and camera |
| `partager ecran`, `arreter partage`, `lever la main`, `baisser la main` | screen and hand |
| `si micro est coupe`, `si camera est coupee`, `si main est levee` | the bar's state |
| `pour chaque p dans participants de reunion "…"` | `p.nom`, `p.micro`, `p.camera`, `p.main` |
| `couper micro de p`, `exclure p` | (hosts) moderation |

**Sound and video go through your meeting server**: the open-source LiveKit software,
which you host. The Humalis server reads its address and keys from the environment,
never from the code:

```
HUMALIS_REUNIONS_ADRESSE=wss://meetings.example.com
HUMALIS_REUNIONS_CLE=…
HUMALIS_REUNIONS_SECRET=…
```

Without these three variables, chats still work and joining a meeting answers that
the service is not set up. To try it at home: `livekit-server --dev` gives
`ws://localhost:7880`, `devkey` and `secret`.

**On each target.** The web (Humalis engine), desktop, Apple (iPhone, iPad, Mac),
Android and Windows (x64 and ARM64) have everything: chats, calls, meetings and
screen sharing. On Windows, sharing shows the whole main screen; on iPhone, it
shows the app. Static pages refuse these phrases at compile time and name the
target to use.

---

## 23. Using an existing API

A `source` block describes an API written elsewhere (in Node, PHP, Python…).
Pages use it like a Humalis server, with the same checks.

```humalis
source "shop" :
    adresse "https://api.example.com"
    enveloppe "data"
    erreur dans "message"
    donnee product :
        id : texte
        name : texte
        price : nombre
    route "api/products" :
        lire une liste de product dans "products"
        lire un product dans "product"

page "catalogue" :
    variable products = []
    titre "New in"
    quand la page se charge :
        envoyer requete vers "api/products" de la source "shop" dans products
    si products est en erreur :
        texte erreur de products
        bouton "Try again"
        quand l'utilisateur clique sur "Try again" :
            recharger products
    pour chaque p dans products :
        lien p.name vers "product_page" avec id p.id

page "product_page" avec parametre id :
    variable product = rien
    quand la page se charge :
        envoyer requete vers "api/products" de la source "shop" avec id dans product
    si product est en chargement :
        texte "Loading the product…"
    si product est introuvable :
        texte "This product does not exist."
        lien "Back to the catalogue" vers "catalogue"
    si product est en erreur :
        texte erreur de product
    si product n'est pas rien :
        titre product.name
        texte "{product.price en euros}"
```

- A page already seen reopens at once: the reads in `quand la page se charge` show their last response, without going through
  `est en chargement` again, then the new one replaces it. These responses stay in the tab's memory; a send to the source and
  the end of the session clear them. (Web and desktop.)
- `est en chargement` (is loading), `est en erreur` (has failed) and `est introuvable` (not found) follow a
  request to a source; `recharger products` runs it again.
- `est introuvable`: the API answers 404, the record does not exist. It is not an error: `est en erreur` stays false,
  and so does `est en chargement`. Without this case, the page would wait forever for a product that does not exist.
- A page that mentions the state of a variable shows the error itself: Humalis adds no message of its own.
- `adresse API`: the address comes from a constant at the top of the file (`constante API =
  "https://api.example.com"`). Before publishing, that line is the only one to change.
- `enveloppe "data"`: the API wraps its data under `data`.
- `erreur dans "message"`: where the API writes its error messages. The message of a refusal (4xx) or of
  a paused service (503) is shown as is, and `raison` gives it; any other failure (500, 502, 504) keeps
  the general message, because its text is not written for the person.
- A 401 makes the app read the session once more. If it is still open, the API's message is shown
  ("The current password is incorrect."); if it is over, the person reads "Sign in to continue."
- `session astratra`: the API uses the Astratra packs' login. Its answers are then expected under
  `data`, and its errors in `message`, like those of the packs. If the API answers without a
  wrapper, write `enveloppe ""`.
- The session lasts **as long as the person is using it**. On the web and the desktop, a click, a key or a scroll renews
  it; after an hour without one, the page goes back to the sign-in. A page that refreshes itself does not count: a
  forgotten tab closes too. The API turns this on with `sessionRenewal` in `@astratra/saas-kit`, and caps the total time
  (twelve hours by default). On iPhone, iPad, Mac and Android, the app already renews its session.
- An answer the page cannot read is an error, not an empty list: the declared wrapper is
  missing, or it is not JSON (an HTML page, a sound, an image). The variable keeps its value,
  `est en erreur` becomes true, and the message says what is missing. A request without `dans`
  does not read the answer.
- A route can `lire` (read), `creer` (create), `modifier` (update, `par
  remplacement` for a PUT) and `supprimer` (delete). A secret token is never
  written in the file: Humalis refuses it.
- A field is written exactly as the API names it: `creeLe`, `product_id`, `URL`. It is read
  (`ligne.creeLe`) and sent back (`avec creeLe = …`) under that name.
- Did the API pick a name Humalis reserves (`le`, `serveur`), or one that means nothing to you?
  Give your own: `horodatage : texte depuis "le"`. Your pages read `mesure.horodatage` and write
  `avec horodatage = …`; the API keeps `le`, even deep inside a record. Within a source, an API
  field has the same name everywhere.
- A `date` field compares as a date: `si ligne.vu_le est inferieur a maintenant`, `lignes dont vu_le est
  superieur a hier` (with `calcul hier = aujourd'hui moins 1 jour`). Time and time zone count: 10:00 in London comes
  after 10:30 in Paris. A missing date is neither before nor after. The same field works with
  `heure de ligne.vu_le` and `{ligne.vu_le depuis}`.
- A field whose keys the API chooses (labels, translations) is a `dictionnaire`
  (`etiquettes : dictionnaire`). It is read like any other: `valeur de "ville" dans
  ligne.etiquettes`, `cles de ligne.etiquettes`. Its keys never change.
- A source's data can be a function's type: `fonction resume avec travail (mission) rend
  texte :`, or `(liste de missions)`.
- A route can be a single object (`route "sante" :` with `lire un bilan`): the request reads it
  without an identifier, into a variable that starts as `rien`.
- Does a response hold a list and what goes with it (a cursor, a total)? Write both:
  `lire un lot` and `lire une liste de signal dans "lignes"`. A variable that starts as `rien` receives the
  whole record (`lot_lu.suivant`, `lot_lu.lignes`); a variable that starts as `[]` receives only the list.
- A request without fields, to a route that only says `creer`, is a submission (a sign-out, a
  code request). If the route can also read, the request reads.
- A source works on the web, desktop, Apple, Android and Windows. A static site refuses
  it.

### A value in the address

Many APIs arrange their routes by team, customer or project. The route names the value
with a colon, and the request gives it between braces, as in a text:

```humalis
source "tracker" :
    adresse "https://api.example.org"
    donnee issue :
        id : texte
        title : texte
    route "teams/:team/issues" :
        lire une liste de issue dans "issues"
        creer issue
        supprimer issue

page "accueil" :
    titre "Teams"
    lien "Blue team" vers "team_page" avec team "blue"

page "team_page" avec parametre team :
    variable issues = []
    titre "Team issues"
    quand la page se charge :
        envoyer requete vers "teams/{team}/issues" de la source "tracker" dans issues
    champ "Title" avec obligatoire
    bouton "Add"
    quand l'utilisateur clique sur "Add" :
        envoyer requete vers "teams/{team}/issues" de la source "tracker" avec title = champ "Title"
        recharger issues
    pour chaque i dans issues :
        texte i.title
        bouton "Remove"
        quand l'utilisateur clique sur "Remove" :
            supprimer i de "teams/{team}/issues" de la source "tracker"
            recharger issues
```

- Humalis links the address to its route: it refuses a route that does not exist or an
  action it does not allow, and knows the fields of the answer.
- An address can hold several values. When the last one points to an item
  (`teams/{team}/issues/{number}` for the route `teams/:team/issues/:id`), the answer is
  that item.
- `supprimer … de` (delete) and `modifier … dans` (update) always target the object. On a route that reads
  a list, they add its identifier at the end: the data therefore has an `id` field. For a single object, or
  an address that already ends with a value, nothing is added (see below).
- An API can ask for a confirmation before deleting: the name typed again, a password. Write it
  as for `modifier`, with one or more fields: `supprimer p de "projets" de la source "suivi"
  avec confirmation = champ "Project name"`.
- Each value travels as a single piece: "a/b" cannot add a part to the address. If the
  value is empty, `rien`, `.` or `..`, nothing is sent and the error says so.
- Braces also work in a full address, after the host:
  `"https://api.example.org/cities/{city}"`. For a route of the server in the same file,
  write `avec id` instead.

### Deleting everything

A route can empty a list at once. Say so in the source, then in the page:

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    donnee memory :
        id : nombre
        texte : texte
    route "memories" :
        lire une liste de memory
        supprimer tout
    route "memories/:id" :
        supprimer memory

page "memories" :
    titre "Memories"
    variable liste = []
    quand la page se charge :
        envoyer requete vers "memories" de la source "atelier" dans liste
    pour chaque s dans liste :
        texte s.texte
    bouton "Delete all"
    quand l'utilisateur clique sur "Delete all" :
        confirmer "Delete all the memories?" avec oui "Delete" et non "Keep" :
            supprimer tout dans "memories" de la source "atelier"
            changer liste par []
```

- `supprimer tout` ("delete everything") always goes under `confirmer`: the person answers first.
- One element is deleted by its own route (`memories/:id`). `supprimer s de "memories"` therefore
  never empties the list.
- An API that asks for a confirmation gets it: `supprimer tout dans "memories" de la source
  "atelier" avec confirmation = champ "Type YES"`.
- This is for an existing API. With the server of the file, delete the records one by one.

### Changing or deleting a single object

A profile, the rights of a project, the secret of an account: the address names one precise object, not
a list. Write it the way the route names it.

```humalis
source "suivi" :
    adresse "https://api.exemple.org"
    donnee projet :
        id : texte
        nom : texte
        droits : texte
    donnee reglage :
        type : texte
        actif : booleen
    donnee profil :
        id : texte
        prenom : texte
    route "profil" :
        lire un profil
        modifier profil
    route "projets" :
        lire une liste de projet
    route "projets/:id/droits" :
        modifier projet
    route "projets/:id/secret" :
        supprimer projet
    route "reglages" :
        lire une liste de reglage
    route "reglages/:type" :
        modifier reglage par remplacement

page "accueil" :
    variable moi = rien
    variable projets = []
    variable reglages = []
    titre "My account"
    quand la page se charge :
        envoyer requete vers "profil" de la source "suivi" dans moi
        envoyer requete vers "projets" de la source "suivi" dans projets
        envoyer requete vers "reglages" de la source "suivi" dans reglages
    champ "First name"
    bouton "Save"
    quand l'utilisateur clique sur "Save" :
        si moi n'est pas rien :
            modifier moi dans "profil" de la source "suivi" avec prenom = champ "First name"
    pour chaque p dans projets :
        texte p.nom
        bouton "Read only"
        quand l'utilisateur clique sur "Read only" :
            modifier p dans "projets/:id/droits" de la source "suivi" avec droits = "read"
        bouton "Erase the secret"
        quand l'utilisateur clique sur "Erase the secret" :
            confirmer "Erase the secret of {p.nom}?" :
                supprimer p de "projets/:id/secret" de la source "suivi"
    pour chaque r dans reglages :
        bouton "Turn off {r.type}"
        quand l'utilisateur clique sur "Turn off {r.type}" :
            modifier r dans "reglages/{r.type}" de la source "suivi" avec actif = faux
```

| What is written | What is sent |
|---|---|
| `modifier p dans "projets"` (the route reads a list) | `PATCH /projets/7` |
| `modifier p dans "projets/:id/droits"` | `PATCH /projets/7/droits` |
| `supprimer p de "projets/:id/secret"` | `DELETE /projets/7/secret` |
| `modifier moi dans "profil"` (the route says `lire un profil`) | `PATCH /profil` |
| `modifier r dans "reglages/{r.type}"` | `PUT /reglages/incident` |

- In the address, `:id` takes the identifier of the object being changed or deleted.
- A route that can only `modifier` or `supprimer`, with no reading, is also a single object. If a page reads
  it `avec id`, it holds several items, and the identifier is added.
- A route that can also `creer`, with no reading, and whose data has no `id` field, is a switch:
  `creer` turns it on, `supprimer` turns it off, on the address itself. Nothing of the object is
  sent: `supprimer` accepts any object.
- If two routes fit, Humalis says so with the line, and what to write.

### Face ID and the sensitive actions of an existing API

With `session astratra`, pages sign in to the API as they would to a Humalis server. Passkeys
(Face ID, Touch ID, Windows Hello) are those of the packs:

```humalis
source "tracker" :
    adresse "https://api.example.org"
    session astratra
    donnee issue :
        id : texte
        title : texte
    route "issues" :
        lire une liste de issue dans "issues"
        supprimer issue

page "accueil" :
    variable issues = []
    titre "Issues"
    quand la page se charge :
        envoyer requete vers "issues" de la source "tracker" dans issues
    bouton "Add a passkey"
    quand l'utilisateur clique sur "Add a passkey" :
        ajouter cle d'acces
    pour chaque i dans issues :
        texte i.title
        bouton "Remove"
        quand l'utilisateur clique sur "Remove" :
            supprimer i de "issues" de la source "tracker"
            envoyer requete vers "issues" de la source "tracker" dans issues
```

- `ajouter cle d'acces` (add a passkey) calls the pack's routes, `/auth/webauthn/register/options`
  and `/auth/webauthn/register/verify`. If the API asks for a proof before adding a passkey (a 403
  answer), the person signs with a passkey they already have, or gives their password: the API
  reads them in `assertionHex` or `password`. Recovery codes are shown once.
- `se connecter par cle d'acces` (sign in with a passkey) needs routes the packs do not have:
  those of a Humalis server, `/auth/cle-acces/connexion/options` and
  `/auth/cle-acces/connexion/verifier`. Without them, the app says so and offers the password.
- **A sensitive action.** The API can refuse a request with status 403 and
  `{ "code": "preuve_recente_requise" }`. The app then asks for the passkey, sends the signature to
  `/auth/preuve-recente`, and sends the request again, only once. Several requests refused together
  make a single prompt. If the person cancels, nothing is sent again and a message says so. There is
  nothing to write in the program.
- `/auth/preuve-recente` receives `{ "assertionHex": "…" }`: the passkey's answer, as JSON then in
  hexadecimal. The challenge comes from `/auth/webauthn/authenticate/options`. The API checks the
  signature and chooses how long the proof lasts.
- **The passkey is lost**, or it was created at another address: the person types one of their
  backup codes. On the web, it is a button in the same window; elsewhere, the code window opens
  when no passkey has signed. `/auth/preuve-secours` receives `{ "code": "…" }`. If the API accepts
  it, the request is sent again, or the new passkey is created. The API decides whether a code is
  still valid: a code works only once. An API answers 409 with a `code` when the account's passkeys
  cannot sign at its address.
- On iPhone, Mac, Android and in the desktop app, the program must have `ajouter cle d'acces` or
  `se connecter par cle d'acces` somewhere: this is what links the app to the API's domain. On Apple,
  compile with `--equipe`. On Android, the API must accept the app's origin
  (`android:apk-key-hash:…`).
- On the web, these windows (passkey, six-digit code, recovery codes) are a
  `<dialog class="humalis-securite">` that the project's CSS draws: `.humalis-securite`,
  `.humalis-securite-entete`, `.humalis-securite-bouton` (and `.humalis-securite-principal`),
  `.humalis-securite-champ`, `.humalis-securite-alerte`, `.humalis-securite-codes`. Without a rule,
  they follow the theme's colours.

### Having a passkey sign a challenge

Some actions ask the person to sign, with their passkey (Face ID, Touch ID, Windows Hello, a
security key), a challenge the server has just sent: restarting a server, approving a
delivery. `signer … avec cle d'acces dans …` has these WebAuthn options signed and stores the
answer in a variable, which goes back as is in a request.

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee ordre :
        action : texte
        options : dictionnaire
    route "actions/defi" :
        creer ordre
    route "actions/signer" :
        creer ordre

page "serveur" :
    variable defi = rien
    variable signature = rien
    titre "Serveur"
    bouton "Redémarrer"
    quand l'utilisateur clique sur "Redémarrer" :
        envoyer requete vers "actions/defi" de la source "atelier" avec action = "redemarrer" dans defi
        essayer :
            signer defi.options avec cle d'acces dans signature
            envoyer requete vers "actions/signer" de la source "atelier" avec reponse = signature
            afficher reussite "Redémarrage demandé"
        si erreur :
            afficher erreur "Rien n'est parti : {raison}"
```

- The challenge is the WebAuthn options object the server sends (`challenge`, `rpId`,
  `allowCredentials`, `userVerification`, `timeout`). The signature is the WebAuthn answer, in
  base64url: `id`, `rawId`, `type`, and `response` with `clientDataJSON`,
  `authenticatorData`, `signature` and `userHandle`.
- A cancellation or a refusal is an error: `essayer` catches it, with its reason; without
  `essayer`, a message says so and what follows does not run.
- The sentence needs a session that knows passkeys: a source with `session astratra`, or a
  server with `connexion par cle d'acces`. It is written in an event.
- Web, iPhone, iPad, Mac, Android and Windows. The static site refuses it.
- A server whose firewall misreads base64url (it sometimes sees `--` in it) receives the
  answer as JSON, then in hexadecimal:

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee ordre :
        action : texte
    route "actions/signer" :
        creer ordre

page "serveur" :
    variable defi = rien
    variable signature = rien
    titre "Server"
    bouton "Signer"
    quand l'utilisateur clique sur "Signer" :
        signer defi avec cle d'acces dans signature
        calcul reponse_hex = en hexadecimal de (en json de signature)
        envoyer requete vers "actions/signer" de la source "atelier" avec reponseHex = reponse_hex
```

### Downloading a route's response

`telecharger "…" de la source "…" dans le fichier "…"` reads a route of the source
and saves its response as is in a file: an export, a PDF, an archive.

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee export :
        nom : texte
    route "organisations/:organisation/export" :
        lire un export

page "reglages" :
    variable organisation = "o1"
    titre "Réglages"
    bouton "Exporter"
    quand l'utilisateur clique sur "Exporter" :
        essayer :
            telecharger "organisations/{organisation}/export" de la source "atelier" dans le fichier "export {organisation}.json"
            afficher reussite "Exporté"
        si erreur :
            afficher erreur "Export impossible : {raison}"
```

- The route must say `lire …`; the request leaves with the source's session, and a
  sensitive action asks the person to confirm (passkey) then retries once, like
  other requests.
- A refusal or a cut goes to `si erreur`, with the reason; no file is saved.
- On Mac and Windows, "Save as" opens; on iPhone and iPad, the share sheet. If the person
  gives up, the event stops there: nothing announces a file that does not exist.
- The proposed name is cleaned: no folder, no forbidden character (`/`, `\`, `:`,
  `*`, `?`, `"`, `<`, `>`, `|`), 150 characters at most, `telechargement` if
  nothing is left.
- A large file never goes through the page's memory: the browser keeps it on disk,
  the apps copy it piece by piece.

### Splitting a source across several blocks

A single `source` can be split across several blocks (in one file or across
multiple files combined with `utiliser fichier`). Single settings (`adresse`,
`session`, `enveloppe`, `delai`, `essais`, `jeton`…) are written once (or
repeated with the exact same value); conflicting values raise an error citing
both lines. `donnee` and `route` entries are merged together:

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee probleme :
        id : texte
    route "problemes" :
        lire une liste de probleme

source "atelier" :
    donnee machine :
        id : texte
    route "serveurs" :
        lire une liste de machine
```

### Talking live with an AI

A person speaks, the AI answers out loud, and either can cut the other off. The API route is
declared in its source with `parler en direct` (talk live); a gesture opens the conversation, and
a variable of the page follows it:

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    route "assistant/direct" :
        parler en direct

page "assistant" :
    variable appel = rien
    titre "Assistant"
    bouton "Talk"
    quand l'utilisateur clique sur "Talk" :
        parler en direct avec "assistant/direct" de la source "api" dans appel
    si appel n'est pas rien :
        si appel.etat est "ecoute" :
            texte "I'm listening."
        si appel.etat est "reflechit" :
            texte "Looking it up…"
        texte "{appel.duree} s"
        texte appel.entendu
        texte appel.dit
        si appel.etat est "parle" :
            bouton "Hush"
            quand l'utilisateur clique sur "Hush" :
                couper la parole
        si appel.fin est "micro refuse" :
            texte "Allow the microphone in the device settings."
        si appel.fin est "quota" :
            texte "Today's limit is reached."
    si micro est coupe :
        bouton "Unmute"
        quand l'utilisateur clique sur "Unmute" :
            activer micro
    sinon :
        bouton "Mute"
        quand l'utilisateur clique sur "Mute" :
            couper micro
    bouton "Hang up"
    quand l'utilisateur clique sur "Hang up" :
        raccrocher
```

| Phrase | What it gives |
|---|---|
| `appel.etat` (state) | `"connexion"` (connecting), `"ecoute"` (listening), `"reflechit"` (thinking), `"parle"` (speaking) or `"fini"` (over) |
| `appel.entendu`, `appel.dit` | what the person, then the AI, just said: at most the last 320 characters, cut on a word |
| `appel.niveau` (level) | how loud the current voice is, from 0 to 1: enough to animate a circle |
| `appel.duree` (duration) | how long the call has lasted, in whole seconds, since it opened: 0 before, then it stops at the end. It keeps counting when the person changes page |
| `appel.fin` (end) | why it is over: `"raccroche"` (hung up), `"silence"`, `"limite"` (time limit), `"quota"`, `"micro refuse"` (microphone denied), `"indisponible"` (unavailable) or `"reseau"` (network) |
| `couper la parole` | the AI stops talking, the conversation goes on |
| `raccrocher`, `couper micro`, `activer micro`, `si micro est coupe` | the same as for a call between people |

- `avec conversation = c.id` adds a value when opening, to resume a conversation:
  `parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = c.id`.
- The microphone is requested at that moment, never before. One conversation is open at a time, and
  leaving the page ends it. To keep it going, write `partout` (below).
- The person's sign-in (`session astratra`) or a `jeton public` (public token) goes with the
  connection, never in the address.
- The API speaks the `@astratra/live` protocol; it chooses the voice and the model.
- It is the same on the web, the desktop, iPhone, iPad, Mac, Android and Windows. The browser or the
  system removes the speaker's echo; where it cannot, the microphone waits until the AI has
  finished, and `couper la parole` is there to interrupt it.

**Keep the call going on other pages, and write during the call.** With `partout` (everywhere), leaving the page no longer
hangs up: people move around the app, switch to another one, and the conversation goes on.

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    route "assistant/direct" :
        parler en direct

variable appel = rien avec partagee

activite en direct "appel" :
    titre "Assistant"
    texte "Call in progress"

page "assistant" :
    titre "Assistant"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct partout avec "assistant/direct" de la source "api" dans appel
    lien "Orders" vers "commandes"

page "commandes" :
    titre "Orders"
    si appel n'est pas rien :
        si appel.etat n'est pas "fini" :
            champ "Message"
            bouton "Envoyer"
            quand l'utilisateur clique sur "Envoyer" :
                ecrire champ "Message" pendant l'appel
                vider champ "Message"
            bouton "Raccrocher"
            quand l'utilisateur clique sur "Raccrocher" :
                raccrocher
```

| Sentence | What it does |
|---|---|
| `parler en direct partout avec … dans appel` | the conversation follows the person; `appel` is a variable at the top of the file, `avec partagee` |
| `ecrire champ "Message" pendant l'appel` | sends a text (2,000 characters at most) as if it had been spoken: the AI answers out loud. Before the call opens or after it ends, nothing is sent |

- `raccrocher`, `couper micro`, `activer micro`, `couper la parole` and `si micro est coupe` then work on every page.
- The conversation ends when the person hangs up or signs out, when the API ends it (silence, limit, quota), and on the web when
  they close or reload the site.
- **Outside the app.** On iPhone and iPad, the sound goes on in the background. An `activite en direct` named after the variable
  (`"appel"`) appears by itself on the lock screen and in the Dynamic Island, and goes away with the call. On Android, an "Ongoing call" notification stays visible with a
  button to hang up: the system requires it to keep the microphone open. Closing the app hangs up.

### Reading an answer as it arrives

An AI API often writes its answer bit by bit: one JSON record per line (NDJSON), or events (`text/event-stream`). Say so in
the route with `et rend une suite de …` ("and returns a series of"), then read each record with `et recevoir chaque … :`
("and receive each"):

```humalis
source "assistant" :
    adresse "https://api.exemple.org"
    session astratra
    donnee question :
        message : texte
    donnee evenement :
        type : texte
        text : texte
    route "discuter" :
        creer question et rend une suite de evenement

page "conversation" :
    variable reponse = ""
    titre "Assistant"
    champ "Message"
    bouton "Envoyer"
    bouton "Arrêter"
    texte reponse avec mise en forme
    quand l'utilisateur clique sur "Envoyer" :
        changer reponse par ""
        essayer :
            envoyer requete vers "discuter" de la source "assistant" avec message = champ "Message" et recevoir chaque evenement :
                si evenement.type est "text" :
                    changer reponse par "{reponse}{evenement.text}"
                si evenement.type est "error" :
                    refuser evenement.text
        si erreur :
            afficher erreur "{raison}"
    quand l'utilisateur clique sur "Arrêter" :
        arreter la reponse
```

- The block runs for each record, in order. The rest of the event waits for the end of the answer.
- `arreter la reponse` ("stop the answer") closes the connection without an error, and what has arrived stays on screen.
  Leaving the page or signing out closes it too.
- A cut, a refusal or `refuser …` in the block goes to `si erreur`. Outside `essayer`, a message is shown.
- An unreadable line is skipped. Two minutes without receiving anything (or the source's `delai`, if longer), or more than
  8 MB, stop the reading with an error.
- The request is never sent again on its own after a cut.
- If the API sends a last record (`type` set to `"result"`, for example), use it to know that the answer is complete: a
  connection closed too early can look like a normal end.
- Field names come from the data type; the source's `enveloppe` does not apply to these records.
- **Targets**: web, desktop, Apple (iPhone, iPad, Mac), Android and Windows. The static site refuses the sentence, and so
  does a source with a `jeton secret`: its gateway waits for the whole answer.

### Receiving audio, an image or a file in a variable

When a route returns binary bytes instead of JSON, declare it at the end of the
route line with `et rend un son`, `et rend une image` or `et rend un fichier`.
The variable keeps both the bytes and their MIME type (`audio/wav`, `image/png`…)
and works directly with `audio …`, `image …` or `jouer le son …`:

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    donnee demande :
        texte : texte
    route "voix" :
        creer demande et rend un son

page "assistant" :
    variable reponse_voix = rien
    titre "Assistant"
    bouton "Écouter"
    quand l'utilisateur clique sur "Écouter" :
        envoyer requete vers "voix" de la source "atelier" avec texte = "Bonjour" dans reponse_voix
        jouer le son reponse_voix
    audio reponse_voix avec description "Réponse de l’assistant"
```

- `et rend une image` checks that the response is actually an image (JPEG, PNG,
  WebP or GIF, detected from its magic bytes); otherwise, a clear error is
  shown.
- If a route returns binary content into a variable without `rend un …`, a
  clear error suggests adding `et rend un son`, `et rend une image` or
  `et rend un fichier` to the route.
- On the web, the browser saves it; on iPhone, iPad, Mac and Android, the share
  sheet offers to save or open it; on Windows, the person chooses where to save
  it. The static site refuses the sentence.

### A source's address in a page

`adresse de la source "atelier"` is a text: the source's base address, as set for the
build (on the web, `VITE_HUMALIS_SOURCE_…` replaces it), otherwise the one written in the
file. Nothing secret: a token is never in it. Useful to show a command to copy:

```humalis
source "atelier" :
    adresse "https://api.exemple.org"

page "aide" :
    titre "Connect a server"
    texte "curl -fsS {adresse de la source "atelier"}/collecteur/installer | sh"
```

Web, iPhone, iPad, Mac, Android and Windows; the static site refuses the sentence.

### The language of the answers

Every request to a source or to the project's server carries `Accept-Language`: the
language the app displays (the one chosen in `langues`, otherwise the base language),
never the phone's or the browser's. The server's error messages therefore arrive in
the language on screen. A source that writes `entete "Accept-Language" vaut "…"` keeps
its own.

### An API that needs a secret key

A secret key must never reach the browser. You only write the name of the
environment variable that holds it:

```humalis
serveur "calendar" :
    donnee reminder :
        texte : texte
    route "reminders" :
        connecte peut lire reminder

source "weather" :
    adresse "https://api.weather.example"
    jeton secret depuis l'environnement "WEATHER_KEY" dans le parametre "key"
    donnee forecast :
        day : texte
        temperature : nombre
    route "forecasts" :
        tout le monde peut lire une liste de forecast dans "days"

page "home" :
    variable forecasts = []
    titre "This week's weather"
    quand la page se charge :
        envoyer requete vers "forecasts" de la source "weather" dans forecasts
    pour chaque f dans forecasts :
        texte "{f.day}: {f.temperature} °C"
```

The pages then go through the Humalis server's gateway
(`/api/passerelle/weather`). The server checks who is calling, adds the key, then
calls the API.

- Configure the final HTTPS address. HTTP is allowed for loopback testing.
  The gateway refuses redirects.
- The API must return JSON or a response with no body. The gateway validates
  the JSON and serves it as `application/json`, including from the cache.
- The project needs a `serveur` block: it makes the call.
- Each route of the source says who can call it: `tout le monde peut …`,
  `connecte peut …` or `seul admin peut …`. An action without a rule is refused.
  `lire une liste de …` opens only the list, `lire un …` a single item. When two routes
  match (`items/:item` and `items/private`), the more precise one decides.
- The key travels in the `Authorization` header by default. `dans le parametre
  "key"` puts it in the address; `dans l'entete "X-Key"` in another header.
- The value goes in the server's `.env` file. Its name is added to
  `.env.exemple`.
- `en cache pendant 30 minutes`, in the source: the server keeps each answer, per route and
  per parameters, for everyone. The API is called only once in that time (a limited or paid API
  costs less). `cache 5 minutes`, for its part, keeps the answer in each person's page.

---

## 24. Data from a file

A CSV table or a JSON file can serve as data, read at compile time:

```humalis
utiliser donnees "products" depuis "./products.csv"

page "catalogue" :
    titre "Catalogue"
    pour chaque p dans products :
        texte "{p.name}: {p.price en euros}"
```

with the file `products.csv` next to it:

```csv products.csv
name;price
Book;12
Pen;2
```

Humalis knows the columns: `p.pricce` would be refused at compile time. This
data is read-only; a page cannot change it.

### A text file

`utiliser texte` (use text) reads a text file at compile time, as it is: line
breaks, quotes and braces included (`{…}` are not read as variables). Its value
is read-only text.

```humalis
utiliser texte "terms" depuis "./terms.txt"

page "terms" :
    titre "Terms of sale"
    texte terms
```

```text terms.txt
Orders ship within 48 hours.
An item can be returned within thirty days.
```

The file is at most 1 MB, next to the Humalis file. Pages read it; a program
reads its files with `lire le fichier`.

### Analysing a data table

In a program, `lire tableau` (read table) opens a data file (CSV, JSON or Parquet) without loading it
whole: a table reads like a list of records (`dont`, `trier … par`, `les 10 premiers de`, `nombre de`,
`somme de t.prix`, `pour chaque`), and the work is only done when the result is read. If
[DuckDB](https://duckdb.org) is installed next to the program (`npm install @duckdb/node-api`), it does the
work, even on millions of rows; otherwise Humalis computes in memory, with the same results (except
Parquet, which needs DuckDB).

```humalis
programme :
    variable ventes = lire tableau "sales.csv"
    afficher nombre de ventes
    variable nord = ventes dont region est "North" et quantite est superieur a 1
    afficher trier nord par produit puis par prix decroissant
    variable lignes = ventes avec colonne total = quantite * prix
    afficher colonnes produit et total de lignes
    afficher moyenne de ventes.prix
    afficher nombre de manquants de ventes.remise
    ecrire lignes dans le fichier "lines.csv"
```

```csv sales.csv
jour;region;produit;quantite;prix;remise
2026-03-02;North;Candle;2;12,5;0,1
2026-03-02;South;Scarf;1;30;
2026-04-11;North;Apricot;3;4,2;0
```

- The compiler reads the columns of the file and their types (text, number, whole number, boolean, date):
  `ventes.regoin` is refused, with the columns of the table. With “;”, `12,5` is a number (spreadsheets in
  French). `avec separateur ";"` (with separator), `et virgule decimale` (and decimal comma) and
  `sans entete` (without header) make it explicit.
- When the file is not there at compile time, a type gives the columns:
  `variable ventes (tableau de vente) = lire tableau chemin`.
- `colonnes a et b de t` keeps columns, `t sans la colonne c` removes one, `t avec colonne x = …` computes
  one, `t avec la colonne x a la place de y` renames one; `colonnes de t` gives their names and types.
- An empty cell is a missing value: `t sans manquants` (or `sans manquants de c`) removes the rows that have
  one, `t en remplissant les manquants de c par 0` replaces them, and calculations ignore them.
- `ecrire t dans le fichier "…"` writes a CSV (“;” and decimal comma), a JSON, a JSON-lines file (`.jsonl`)
  or, with DuckDB, a Parquet file; `afficher t` shows the first 20 rows.

A summary (`resume`) groups the rows, like the server summary. `compter t par c` counts the rows of each
value, and `statistiques de t` summarises each number column:

```humalis
programme :
    variable ventes = lire tableau "sales.csv"
    variable bilan = resume de ventes :
        calcul chiffre = somme de quantite * prix
        calcul combien = nombre de ventes
        calcul prix_median = mediane de prix
        regroupe par region et debut de mois de jour
    afficher bilan
    variable total = resume de ventes :
        calcul chiffre = somme de quantite * prix
    afficher total.chiffre
    afficher compter ventes par region
    afficher statistiques de ventes
    afficher tableau croise de ventes par region et produit avec somme de quantite
```

- In a summary, `somme de`, `moyenne de`, `minimum de`, `maximum de`, `mediane de` and `ecart type de` (the
  population standard deviation) take the rest of the line: `somme de quantite * prix`. To combine two
  calculations, use brackets: `(somme de remise) / (nombre de ventes)`.
- Groups come in the order of their first appearance; a sum with no value is 0.
- Rows are grouped by a column, or by a part of a date: `annee de`, `mois de`, `debut de mois de`,
  `debut de semaine de`, `debut d'annee de`.
- `tableau croise de t par a et b avec …` (cross table): one row per value of `a`, one column per value of
  `b`. Its columns come from the data: it is shown, written or plotted.

A computed column can read the neighbouring rows, in the order of the table (after a sort):

```humalis
programme :
    variable ventes = lire tableau "sales.csv"
    variable suivi = (trier ventes par jour) avec colonne cumul = cumul de quantite et colonne rang = rang par prix decroissant
    afficher suivi avec colonne hausse = prix - precedent de prix et colonne tendance = moyenne glissante de prix sur 2 lignes
    afficher suivi avec colonne cumul_region = cumul de quantite dans chaque region
```

- `cumul de c` (running total up to the row), `rang par c` (rank: 1 for the smallest value, or the largest with
  `decroissant`; equal values share a rank), `precedent de c` and `suivant de c` (previous and next value, nothing
  at the edges), `moyenne glissante de c sur 7 lignes` (moving average of the row and the six before it, missing
  values ignored).
- `dans chaque region` (within each region) starts the calculation again for each group.

Two tables are joined on a common column:

```humalis
programme :
    variable ventes = lire tableau "sales.csv"
    variable regions = lire tableau "regions.csv"
    afficher joindre ventes et regions par region
    afficher joindre ventes et regions par region en gardant toutes les lignes de ventes
```

```csv regions.csv
region;responsable
North;Team A
East;Team B
```

- By default only the rows that have a match remain; `en gardant toutes les lignes de ventes` (keeping all
  the rows of ventes) keeps the others too (their `regions` columns are empty), `en gardant toutes les
  lignes` keeps those of both sides.
- `en reliant ventes.region avec regions.code` (linking … with …) joins two columns with different names.
- Two tables that share another column name are refused: rename one of them first.

A `decimal` column keeps every digit, as everywhere in Humalis: amounts in a file are read as exact decimals when the
row type says so (`prix : decimal`), and a Parquet `DECIMAL` column (a database export) is one by itself.

```humalis
type vente :
    region : texte
    quantite : nombre entier
    prix : decimal

programme :
    variable ventes (tableau de vente) = lire tableau "sales.csv"
    variable lignes = ventes avec colonne total = (en decimal de quantite) * prix et colonne moitie = prix / 2
    variable bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul prix_moyen = moyenne de prix
        regroupe par region
    afficher bilan
    afficher somme de lignes.total
```

- `+`, `-`, `*`, `somme de`, `minimum de`, `maximum de`, `cumul de` and comparisons are exact; `/`, `moyenne de`
  and `moyenne glissante de` follow the decimal rule: the exact quotient, rounded to 20 decimal places.
- A decimal does not mix with a number: `en decimal de quantite` converts a whole number, `en nombre de prix` a
  decimal. `mediane de` and `ecart type de` work on numbers: convert first.
- A decimal is written as text in JSON (`"12.5"`), with a decimal comma in CSV (`12,5`).
- With DuckDB, a decimal keeps at most 38 digits, 18 of them before the point after a division.

What the phrases cannot say yet is written in DuckDB SQL, under `requete sql :` (SQL query): the program's tables are
visible by their name, and `{seuil}` becomes a parameter, never pasted into the text. The compiler does not read the
SQL: a type gives the columns of the result.

```humalis
type bilan :
    region : texte
    chiffre : nombre

programme :
    variable ventes = lire tableau "sales.csv"
    variable seuil = 5
    variable gros (tableau de bilan) = requete sql :
        SELECT region, sum(quantite * prix) AS chiffre
        FROM ventes
        WHERE prix > {seuil}
        GROUP BY region
        ORDER BY chiffre DESC
    afficher gros
```

A single reading query (`SELECT`, `WITH` or `FROM`): no `INSTALL`, no `ATTACH`, no second query. A value between
quotes (`'{ville}'`) is refused, since it would be pasted into the text. SQL needs DuckDB.

Text is sorted in French order, and a sort keeps the previous order for equal values. Tables are read in a
program: `--cible programme` and `humalis lancer` (DuckDB if it is installed, otherwise the calculation in memory;
`HUMALIS_DONNEES=repli` forces the latter), and `--cible programme --natif`, linked to DuckDB's C library
(`make DUCKDB_C=/folder/of/duckdb`); in web, desktop, Apple, Android and Windows pages, and in server tasks and
actions (below). The static site refuses them for now, with their line. `HUMALIS_DONNEES_TRACE=1` shows each query
sent to DuckDB, and how long it took.

### A table in a page

A page reads a table the way a program does, and shows it with `tableau … par`: a real table, its columns as
headings, 50 rows at a time, then a "Voir plus" (see more) button. A page calculation that reads a table is
computed on the side, without blocking the page: `est en chargement` is true while it runs, `erreur de` says what
went wrong, as for a request.

```humalis
type vente :
    region : texte
    quantite : nombre entier
    prix : decimal

page "analyse" :
    titre "Les ventes"
    calcul ventes (tableau de vente) = lire tableau "ventes.csv"
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    si bilan est en chargement :
        texte "Calcul en cours…"
    si bilan est en erreur :
        texte erreur de bilan
    texte "Total : {somme de ventes.prix}"
    tableau bilan par 50
```

- `lire tableau "ventes.csv"` reads a file placed next to the Humalis file: compilation copies it into the site,
  and the page downloads it once. A path that leaves the folder is refused.
- `lire tableau choisi` reads the file the person chose (`fichier "…" dans choisi`), on their device: it is never
  sent anywhere. Its columns come from the written type: `calcul ventes (tableau de vente) = lire tableau
  choisi`. Until something is chosen, the table has nothing to show, with no error.
- An SQL query too: `calcul gros (tableau de bilan) = requete sql :`.
- A chart is drawn from a table as from a list of records: `graphique en barres bilan avec etiquette region et
  valeur chiffre et description "…"`.
- The calculation happens in the page, with the same results as the program: through DuckDB-WASM when the site
  hosts its extensions (below), otherwise in memory (CSV, JSON, lists; Parquet and `requete sql` need DuckDB).
- With `hors ligne` in the `site` block, the data and DuckDB are kept on the device on the first visit: the page
  then opens without a network.

**DuckDB-WASM, hosted by the site.** Compilation adds it to the project (`@duckdb/duckdb-wasm`) when pages read
tables and it is given its three extensions, `icu` (French order), `parquet` and `json`, in the
`HUMALIS_DUCKDB_EXTENSIONS` folder (the files `icu.duckdb_extension.wasm`, `parquet.duckdb_extension.wasm` and
`json.duckdb_extension.wasm` of DuckDB-WASM v1.5.4, `wasm_eh` build). The site serves them itself, under
`humalis/duckdb/`: the page makes no request outside the site, neither to a CDN nor to DuckDB's extension
repository, whose automatic installation is turned off. The desktop application receives the same files.

**On iPhone, iPad, Mac, Android and Windows**, the same phrases give the same results, computed in memory by the
application (in Swift, Kotlin or C#), off the screen's thread: the page stays smooth during the calculation. A file read
by a page is bundled with the application; a chosen file is read on the device. Parquet and `requete sql` need
DuckDB, which these applications do not embed: the page says so, with the line.

### A table in the server

A scheduled task or a server action reads a table the way a program does: to import a file into the data, or to
compute a summary.

```humalis
serveur "boutique" :
    donnee vente :
        region : texte
        prix : nombre
    donnee bilan :
        total : nombre
        chers : nombre
    route "ventes" :
        tout le monde peut lire vente
        seul admin peut creer vente
    route "bilans" :
        tout le monde peut lire bilan
        seul admin peut creer bilan
        seul admin peut faire "importer" sur bilan avec seuil : nombre :
            calcul ventes = lire tableau "imports/sales.csv"
            pour chaque l dans ventes dont prix est superieur a seuil :
                creer vente avec region = l.region et prix = l.prix
            changer bilan.total par somme de ventes.prix
            changer bilan.chers par nombre de (ventes dont prix est superieur a seuil)
    tous les jours a 4 h :
        calcul combien = nombre de (lire tableau "imports/sales.csv")
        creer bilan avec total = combien et chers = 0
```

- The path is written as is, relative to the project: never a received value, an absolute path or "..". Compilation
  copies the file into the produced server's `donnees-tableaux/` folder, the only place where it reads its tables
  (`HUMALIS_DOSSIER_TABLEAUX` changes it); a file placed there later is read the same way.
- The calculation does not block the server. DuckDB is installed with it when it can be (an optional dependency),
  closed before any query: no extension, no network, no file outside the folder, settings locked; its memory and
  threads are set with `HUMALIS_DUCKDB_MEMOIRE` and `HUMALIS_DUCKDB_FILS`. Without it, the calculation is done in memory.
- A value received by the action (`seuil`) or a field of its record (`bilan.seuil`) is read in the table; a named table
  (`calcul ventes = …`) is read again by those that use it.
- `humalis lancer` does not compute server tables yet: it says so; compile with `--cible serveur`.

---

## 25. Choosing and uploading a file

```humalis
page "profile" :
    variable photo = rien
    titre "My profile photo"
    fichier "Choose a photo" dans photo accepte images avec maximum 5 Mo
    si photo est different de rien :
        image photo.apercu avec description "Preview of the chosen photo" et proportions 1 sur 1
        texte photo.nom
```

`fichier "…" dans photo` lets people pick a file; `accepte images` limits it to
images, `maximum 5 Mo` to 5 MB. On Mac, iPad and Windows, a file can also be dropped on the
button from another app, with the same checks. The page checks type and size to help the
person; the server receiving the file must always check again. Uploading goes
through a `source`: `envoyer fichier photo vers "…" de la source "…"`, with a
progress bar (`suivi dans upload`). The file leaves in a form, or alone
with `en corps brut`. The method follows the source's route: `creer photo` sends it
with POST, `modifier photo` with PATCH, `modifier photo par remplacement` with PUT.
A route that says both `creer` and `modifier` is refused: keep only one.

In a chat, a picture can also be pasted from the keyboard, into the field where people write:

```humalis
page "discussion" :
    variable attachment = rien
    titre "Discussion"
    champ texte long "Message"
    quand l'utilisateur colle un fichier dans "Message" dans attachment :
        afficher "{attachment.nom} is attached."
    si attachment est different de rien :
        texte attachment.nom
```

The variable receives a file like any other: `attachment.nom`, `attachment.taille`, `attachment.apercu`,
`envoyer fichier attachment`. Several files pasted together give one event each. Text pastes as usual, even when a picture
comes with it (a spreadsheet copies both). Type and size are not limited here: check `attachment.type` (`image`) and
`attachment.taille`. On a phone or a tablet, the picture comes from "Paste" in the menu that opens on the field, or from the
one the keyboard suggests; on a computer, from the shortcut, the menu or a right-click.

Does an API want the content inside JSON? `en base64 de file` gives it as text, and `octets de file` as bytes (for
`empreinte de`, or `texte de (octets de file)` for a text file). `file.mime` is its exact type (`image/png`), while
`file.type` is only its family (`image`): `envoyer requete vers "files" de la source "api" avec content = en base64 de file`.
The file is read just before the action, 25 MB at most; a missing or unreadable file stops the event like a refused
request, or goes to `si erreur`. This is written in an action of an event, not in a condition nor in what the page shows.

```humalis
source "api" :
    adresse "https://api.example.com"
    donnee attachment :
        name : texte
        content : texte
    route "attachments" :
        creer attachment

page "message" :
    variable file = rien
    titre "Attach a file"
    fichier "Attach" dans file accepte images ou pdf avec maximum 5 Mo
    bouton "Send"
    quand l'utilisateur clique sur "Send" :
        si file n'est pas rien :
            essayer :
                envoyer requete vers "attachments" de la source "api" avec name = file.nom et content = en base64 de file
            si erreur :
                afficher erreur "{raison}"
```

`avec icone "photo"` shows the icon alone on the button; the label is still
read by screen readers and shown on hover.

`accepte` knows `images`, `audio`, `videos`, `pdf` and `documents`. For other
files, write their extensions in quotes, with their dot: the file is then
recognised by its name, and `f.type` gives its extension (`cbz`). Both can be
mixed: `accepte images ou ".heic"`. An extension that could carry script
(`.svg`, `.html`, `.js`…) is refused.

```humalis
page "import" :
    variable volumes = []
    titre "Import volumes"
    fichier "Choose volumes" dans volumes accepte ".cbz", ".cbr", ".pdf" avec plusieurs
    pour chaque v dans volumes :
        texte v.nom
```

### Storing a file in the project's server

A `fichier` field in a server data type keeps a real file: a comic volume, a
PDF, a video. It says what it accepts (like the file picker) and its maximum
size, which is required. A data type has a single file field.

```humalis
serveur "media" :
    donnee volume par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".pdf", ".epub" avec maximum 500 Mo
    route "volumes" :
        connecte peut lire volume
        connecte peut creer volume
        connecte peut supprimer volume

page "import" :
    variable choisi = rien
    variable envoi = 0
    variable volume = rien
    titre "Import a volume"
    fichier "Choose a volume" dans choisi accepte ".cbz", ".pdf", ".epub"
    bouton "Upload"
    progression envoi avec maximum 100 et description "Uploading the volume"
    si volume est different de rien :
        texte "{volume.fichier.nom} is stored ({volume.fichier.taille} bytes)."
        lien "Download" vers volume.fichier.adresse
    quand l'utilisateur clique sur "Upload" :
        envoyer fichier choisi vers "volumes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans volume
```

- `envoyer fichier … vers "volumes"`, **without** `de la source`, targets a
  route of the project's server. `avec field = value et …` gives the other
  fields of the record; `suivi dans` receives the progress (0 to 100);
  `fichier dans` receives the created record.
- The server checks the route's rights (`creer`), then the extension, then the
  size **while reading**: past the maximum it cuts the upload and keeps
  nothing. The file is stored under a random name, never the one sent.
- The page reads `v.fichier.nom` (name), `v.fichier.type`, `v.fichier.taille`
  (size), `v.fichier.pages` and `v.fichier.adresse` (address). The address
  (`/api/volumes/<id>/fichier`) serves the file to whoever may read the record:
  with `par compte`, each account only opens its own. An image or a PDF is
  displayed, other files are downloaded; large files are read in pieces
  (`Range`).
- Deleting the record deletes its file. A record's file cannot be changed:
  delete the record and upload a new one. Such a record cannot be created with
  `envoyer requete` either.
- Where files go: the server's `HUMALIS_STOCKAGE` folder (`donnees/fichiers` by
  default), or an S3-compatible storage such as Cloudflare R2:
  `HUMALIS_STOCKAGE=s3://bucket`, with `HUMALIS_S3_POINT`, `HUMALIS_S3_CLE`,
  `HUMALIS_S3_SECRET` and `HUMALIS_S3_REGION`. The database backup does not copy
  files: back up the folder, or the bucket, separately.
- `humalis lancer` keeps files in memory (256 MB at most in total); they vanish
  when it stops. The web, engine and desktop targets and the Apple apps (iPhone,
  iPad, Mac) upload the file, with the signed-in person's session; the Android
  and Windows apps cannot upload to the project's server yet: their compilation
  says so, with the line.

### Reading the pages of a volume

When the field accepts `.cbz` or `.epub`, the server reads the archive's index
on upload, without unpacking all of it, and serves each image on its own:
enough for a reader, page by page. Nothing new to write in the server.

```humalis
serveur "media" :
    donnee volume par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".epub" avec maximum 500 Mo
    route "volumes" :
        connecte peut lire volume
        connecte peut creer volume

page "volumes" :
    variable volumes = []
    titre "My volumes"
    pour chaque v dans volumes :
        si v.fichier.pages est supérieur à 0 :
            lien "{v.serie} {v.numero} ({v.fichier.pages} pages)" vers "reader" avec volume v.id
        sinon :
            texte "{v.serie} {v.numero}: no pages to read"
    quand la page se charge :
        envoyer requete vers "volumes" dans volumes

page "reader" avec parametre volume :
    variable volumes = []
    variable numero = 1
    calcul this_volume = premier de volumes dont id est égal à volume
    calcul total = this_volume.fichier.pages
    titre "Reader"
    progression numero avec maximum total et description "Progress"
    image "{this_volume.fichier.adresse}/pages/{numero}" avec description "Page {numero}" et prioritaire
    bouton "Previous page"
    bouton "Next page"
    quand la page se charge :
        envoyer requete vers "volumes" dans volumes
    quand l'utilisateur clique sur "Previous page" :
        si numero est supérieur à 1 :
            changer numero par numero - 1
    quand l'utilisateur clique sur "Next page" :
        si numero est inférieur à total :
            changer numero par numero + 1
```

- `v.fichier.pages` is the number of pages: the archive's images (`.jpg`,
  `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`), in the natural order of their
  names (`2.jpg` before `10.jpg`, folder by folder), without `__MACOSX` or
  hidden files. An EPUB follows its reading order when it gives one.
- `{v.fichier.adresse}/pages/3` serves page 3, with the same rights as the
  record (with `par compte`, each account only reads its own volumes). It is
  unpacked while being read and kept by the browser. A page that does not exist
  answers 404.
- A damaged or booby-trapped archive (too many entries, a page over 50 MB once
  unpacked, a compression ratio over 200 to 1, an unknown method) is still
  accepted: `pages` is 0 and the file can still be downloaded. A PDF, a CBR or
  any other file has no pages (0).
- A volume uploaded before this version has no pages: upload it again.

---

## 26. Charts

Every chart (`graphique`) has a description (for people who cannot see it)
and a "See the data" button that shows the table.

```humalis
page "figures" :
    variable sales = [fiche avec month "January" et amount 1200 et purchases 900, fiche avec month "February" et amount 1800 et purchases 1100, fiche avec month "March" et amount 1500 et purchases 950]
    variable expenses = [fiche avec item "Rent" et total 500, fiche avec item "Groceries" et total 300, fiche avec item "Transport" et total 50]
    variable visits = [120, 180, 150, 210, 260, 320, 90]
    titre "Our figures"
    graphique en courbe sales avec etiquette month et valeur amount en euros et description "Sales rise from January to February, then dip slightly in March."
    graphique en courbe douce et remplie sales avec etiquette month et valeur purchases en euros et description "Purchases follow sales, a little lower."
    graphique en barres sales avec etiquette month et description "Sales exceed purchases every month." :
        serie "Sales" valeur amount en euros avec couleur bleu
        serie "Purchases" valeur purchases en euros avec couleur orange
    graphique en camembert expenses avec etiquette item et valeur total en euros et description "Rent is more than half of the expenses."
    graphique en barres visits avec etiquettes ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] et couleur vert et proportions 2 sur 1 et description "Visits rise until Saturday."
```

The kinds: `en courbe` (line), `en barres` (bars), `en camembert` (pie).

`en courbe douce et remplie` (smooth and filled) rounds the line and lays a background of the same
colour under it, fading out down to zero. The curve goes through every value without ever overshooting
it: it shows no peak and no dip that the data does not have. The two words go together, before the list.

Charts can be read by touch or with the mouse: touching a point, a bar or a
slice shows its label and value, and sliding a finger moves the bubble along.
With the keyboard, the arrow keys go from one value to the next. With many
values, the chart scrolls sideways and shows the latest ones first.
`etiquette` names the field used for labels, `valeur` the field used for
values, `serie` adds a series.

---

## 27. Maps

```humalis
page "find_us" :
    variable shops = [fiche avec name "Lyon" et latitude 45,764 et longitude 4,8357, fiche avec name "Lille" et latitude 50,6292 et longitude 3,0573]
    titre "Find us"
    carte "Our shop in Paris" avec latitude 48,8566 et longitude 2,3522 et zoom 15
    carte "Our other shops" :
        pour chaque s dans shops :
            marqueur s.name avec latitude s.latitude et longitude s.longitude
```

`carte` is a map, `marqueur` a marker. Tiles come from OpenStreetMap by
default. For a busy site, choose a tile provider with `tuiles "…"` and its
`attribution "…"`.

---

## 28. Several languages

You write the code in French; the **site** can speak several languages. The
first language of the block is the language of the written texts.

```humalis
langues :
    anglais
    francais

traductions francais :
    "See the catalogue" : "Voir le catalogue"

page "home" :
    selecteur de langue
    variable cart = 3
    titre "Welcome" en francais "Bienvenue"
    texte "{cart item} in the cart" en francais "{cart article} dans le panier"
    bouton "See the catalogue"
    quand l'utilisateur clique sur "See the catalogue" :
        rediriger vers "catalogue"

page "catalogue" :
    titre "The catalogue" en francais "Le catalogue"
    lien "Back to home" en francais "Retour à l'accueil" vers "home"
```

- `langues :` lists the languages (`francais`, `anglais`…), one per line or
  on the same line separated by commas: `langues : anglais, francais`.
- `en francais "…"` gives another language's version of a text.
- `sans traduction` ("without translation") keeps the same text in every
  language, for a proper noun: `lien "GitHub" sans traduction vers "https://github.com"`. The text
  stays as you write it, punctuation included: `texte "return total(somme);" sans traduction`.
- `traductions francais :` translates a repeated text once.
- A translated choice gives its value, the one sent to the server in every language:
  `choix "Size" parmi ["Small" en francais "Petit" valeur "S", "Large" en francais "Grand" valeur "L"]`.
- `selecteur de langue` shows the language switcher; `changer langue par
  anglais` and `si langue est anglais :` are used in events.
- `changer langue par automatique` clears the person's choice: the device's language comes back at once,
  or else the first one of the block. `si langue est automatique :` tells whether it follows the device;
  `si langue est anglais` stays true when the device is in English. With one address per language, the site
  goes to the address of the browser's language.
- The message of `copier` is translated like any other text:
  `copier code avec message "Copied" en francais "Copié"`.
- Humalis reports at compile time every text that lacks its translation.
  Humalis's own messages (required field, loading…) follow the language.

### Available languages

Six languages are available: `francais` (French), `anglais` (English),
`espagnol` (Spanish), `portugais` (Portuguese), `swahili` and `lingala`. A
text's version is written with the language's name: `en espagnol "…"`,
`en portugais "…"`.

```humalis
langues : anglais, espagnol, portugais

page "home" :
    selecteur de langue
    titre "Welcome" en espagnol "Bienvenido" en portugais "Bem-vindo"
    bouton "Book" en espagnol "Reservar" en portugais "Reservar"
```

In each language, Humalis's own messages are translated, and numbers, dates,
amounts and plurals follow its rules. So do `en date longue`, `en lettres`,
`avec majuscule` and `initiales de`, and `{debut depuis}`: "il y a 5 minutes" becomes
"5 minutes ago". A text made of a single value (`texte "{debut depuis}"`) has nothing to
translate: it follows the language on its own, in the page, a calculation or a function
(`rendre "{jour en date longue}"`). A text sent to the server does not change with the
language. In Lingala, `en lettres` keeps the digits.

### One address per language

`avec adresse par langue` (with an address per language), at the end of the
languages line, gives each language its own address. The first language keeps
the plain addresses (`/menu`); the others get their prefix (`/fr/menu`).

```humalis
langues : anglais, francais avec adresse par langue

page "home" :
    titre "Welcome" en francais "Bienvenue"
    lien "The menu" en francais "La carte" vers "menu"

page "menu" :
    titre "The menu" en francais "La carte"
```

Each page is then written ahead of time in each language, with the links that
connect its versions for search engines. The page arrives already in its
language, without waiting for a script. This works on the website.

Only the pages of the site take this prefix: a link to a file (`vers "/press.pdf"`) keeps the same address in every
language.

These links between versions need the full address of the site: give it when
publishing (`humalis compile … --adresse https://…`, or `adresse "https://…"`
in the `site` block). Without it, they are not written and the command says so.

This option is only written on the one-line form: `langues : anglais, francais
avec adresse par langue`.

---

## 29. Publishing a site

The `site :` block at the top of the file describes the site for search
engines and social networks. The `apercu :` (preview) block sets one page.

```humalis
site :
    nom "The Corner Café"
    description "Seasonal cooking in the heart of the city, open Monday to Saturday."
    logo "./logo.svg"
    image "./share.png"
    adresse "https://cornercafe.example"

page "home" :
    titre "The Corner Café"

page "cart" :
    apercu :
        indexation non
    titre "Your cart"

page "about" :
    apercu :
        titre "Who we are"
        description "The story of The Corner Café, seasonal cooking since 2020, in the heart of the city."
    titre "About"
```

With an `adresse`, the web target writes the sitemap (`sitemap.xml`) and
`robots.txt`. A page with `indexation non` is left out of search engines.
`robots.txt` also tells AI tools the site may appear in their searches and serve as a
source for their answers (`Content-Signal: search=yes, ai-input=yes`). Humalis warns when a title or description is too long or too short for search
engines.

### Version and pre-release check

```humalis
site :
    nom "Valley Run"
    version "1.2.0"
    numero 7
    logo "./logo.png"

page "accueil" :
    titre "Welcome"
    texte "Follow the trails through the valley and find your way back to the start."
```

`version` sets the displayed version. Write three numbers separated by dots,
inside quotes. `numero` is a positive integer written in digits. Increase it
with each submission, even when the displayed version stays the same.

Apple and Android use both values. The Android Gradle properties `humalis.version`
and `humalis.numero` still take precedence. Windows uses the version in the
project and as the installer default. Web and desktop use it in their metadata.

Run this command before publishing.

```sh
humalis verifier-magasin course.humalis --cible apple
```

Choose `apple`, `android`, `windows` or `web`. The command compiles in memory and
checks the name, both settings, the icon, media size, permissions and debug
options. It returns 0 if all required checks pass and 1 if you need to fix an
issue. Media-size warnings are advisory. Compare the build number with the
last submission before publishing.

Use a square PNG of at least 1024×1024 for Apple or 512×512 for Android. For
Windows, the same square PNG is scaled down to 256×256 at compile time (an ICO containing a 256×256 image is also accepted), so a single 1024×1024 logo serves every target.
For the web, use a square PNG of at least 512×512 or a square SVG.

The real weight of an application only exists once Xcode, Gradle or .NET has built it. Weigh it then:

```sh
humalis peser build/Boutique.app
```

`peser` reads an `.app`, `.ipa`, `.apk`, `.aab`, `.exe`, `.zip` or a site's folder. The command gives the
weight of each part (code, libraries, extensions, images, fonts, sounds and videos) and shows what deserves
a look: debugging data left in a published version, a file that is there twice, an extension that received a
copy of the application's code, Android code from which nothing was removed. Nothing is sent.

To follow the weight from one version to the next, keep a reference with your project:

```sh
humalis peser build/Boutique.app --accepter "first published version"
```

It is stored in `poids/macos.json` (or `ios`, `android`, `windows`, `web`). From then on, `humalis peser` compares:
above 10 % and one million bytes more, it warns. It only compares what can be compared: the same platform, the same
format, the same processors and the same extensions. A `poids.json` file next to it sets the thresholds, and
can block (the command then returns 1):

```json
{
  "android": { "avertir": 10, "bloquer": 25, "maximum": "30 Mo" },
  "ios": { "avertir": 5 }
}
```

`--limite "80 Mo"` gives a maximum for one run, `--exiger` also blocks on a warning, and
`--json rapport.json` writes the report for another tool. A lighter application is not necessarily a working
one: open it and try it.

Humalis says a few sentences by itself: an expired session, a forgotten field, a server that does
not answer. In French, Spanish and Portuguese they are formal. `ton familier` ("familiar tone")
makes them informal:

```humalis
site :
    nom "The Counter"
    ton familier

page "home" :
    titre "Welcome"
```

This covers the pages, the apps, the server's messages and its emails. Your own texts never
change. An API that already exists keeps its sentences. English has a single form: nothing changes.
`ton poli` ("polite tone") is the default.

`hors ligne` (offline), a line of the `site :` block, keeps the site's pages on the device:

```humalis
site :
    nom "Le Comptoir"
    hors ligne

page "accueil" :
    titre "Bienvenue"
```

On the first visit, every page and its files are kept; after that, the site opens
without a network, and the browser offers to install it as an application. With a
network, the page always comes from the site, so it stays up to date. A page never
opened says there is no network. Server data (`/api`, `/auth`) is never kept. Each
compilation that changes the site replaces what was kept. For the installed
application's icon, also give a `logo` (a 512-pixel square PNG, or an SVG). The `marque`
colour of the `theme` block colours its bar, and `couleur fond` its launch screen.

On the desktop, the same `adresse` is used for automatic updates: the installed
application looks for a new version in the `mises-a-jour/` folder of that
address. `npm run paquet` prepares everything (the `.dmg` installer for Mac, the
`.exe` for Windows, and the `latest*.yml` files): you put these files in that
folder. On a Mac, automatic updates need a signed application.

An application without a public site gives the address at the top of the file:

```humalis
mises a jour depuis "https://downloads.example.com/shop"

page "accueil" :
    titre "Shop"
```

The installed application looks for its new versions at this address when it
starts, and downloads them in the background. On Mac and Windows, it then offers to
install them right away and opens again; "Later" installs them when it closes. The
address is in `https`, without a password; it takes precedence over the one of
the `site` block. Without either, the application does not update by itself: it
keeps its original engine, and the command says so when compiling.

#### The Mac logo: light, dark, glass

macOS shows icons light, dark, in glass or tinted, as the person chose. A PNG has only one version. `sur macos`
(on macOS) gives the Mac an Icon Composer document (it comes with Xcode), which has them all:

```humalis
site :
    nom "Le Comptoir"
    logo "./logo.png"
    logo "./Comptoir.icon" sur macos

page "accueil" :
    titre "Welcome"
    texte "Seasonal cooking in the heart of the city, open Monday to Saturday."
```

- The first `logo` stays the one of the site, of phones and of Windows. Without the second line, the Mac uses it too.
- `Comptoir.icon` is a folder next to the program: its `icon.json` and its images.
- The Mac application has to be built with Xcode 26 or later (`--cible apple`).

#### On Mac and Windows, natively

The same sentence updates native applications (`--cible apple` for the Mac,
`--cible windows`). A new version is code that runs: it must be signed by you. Create
your key once:

```
humalis signer cles-application ~/shop-keys
```

- `mises-a-jour.pub`, the public key, goes next to the main file;
- `mises-a-jour.cle`, the private key, stays with you, outside the project, with a copy in
  a safe place. Without it, applications already installed can never be updated again.

Without a public key, compilation continues and says so: the application does not update by
itself. It never installs a version without a signature, nor an older version.

To publish a version, raise `version` and `numero`, compile, then, in the generated project:

```
HUMALIS_CLE_MISES_A_JOUR=~/shop-keys/mises-a-jour.cle sh publier.sh maj     # Mac
.\publier.ps1 -Version 1.2.0 -MiseAJour                                      # Windows
```

Put the contents of `mises-a-jour` at the address written in the program. On Windows, publish
once per processor (`-Architecture arm64` for ARM PCs).

**Rolling out gradually.** `HUMALIS_PROGRESSIF=7` (Mac) or `-Progressif 7` (Windows) spreads the
arrival over seven days: one more group each day. If a problem shows up, put the previous list
back online, kept in `liste-precedente`: the others will not receive it. `HUMALIS_URGENTE=oui` or
`-Urgente` does the opposite: a serious fix goes to everyone at once.

Good to know: outside the Mac App Store, an application for Macs other than yours needs a
"Developer ID" certificate and notarization. On Windows, the installer asks for the person's
approval.

#### Through the Microsoft Store

The Microsoft Store signs the application itself: no certificate to buy, and no warning on first
launch. It also handles updates.

1. In `site :`, write `nom`, `version "1.0.0"` and `logo "./logo.png"` (a square PNG of at least
   256×256). The store refuses a version that starts with 0.
2. In your Microsoft Store account (Partner Center), reserve the same name, then look for the
   application's identity ("Product identity"): three values to copy exactly as written.
3. Make the package. The command works on Windows, Mac and Linux, with the .NET 10 SDK:

```sh
humalis compile boutique.humalis --cible windows --sortie boutique-windows
humalis paquet-magasin boutique-windows --nom 12345Example.Shop --editeur "CN=0A1B2C3D-0000-1111-2222-333344445555" --editeur-affiche "My company" --architecture x64,arm64
```

4. Upload the `.msix` files from `boutique-windows/publication` to Partner Center. They are not
   signed: this is expected, the store signs them after its review.

The store asks why the application has the `runFullTrust` permission: it is a desktop program (WPF)
and needs it to open.

The same project gives both the store package and the `.msi` installer. Installed by the store, the
application behaves slightly differently:

- `mises a jour depuis` looks for nothing: the store takes care of it;
- `en arriere plan` runs every fifteen minutes, as long as the application is open;
- `lancer au demarrage de l'ordinateur` starts after the person has opened it once; before Windows 10
  2004, `avec discret` still opens the window;
- a file that only has a `menu clic droit` also offers the application in "Open with", and opening it
  that way runs the menu command;
- `quand on partage vers l'application` does not receive anything yet;
- there is nothing to remove with `--desinstaller`: Windows removes everything with the application.

#### On Android and iPhone

A phone only installs through its store. On Android, Google Play can do the work while the person
uses the application:

```humalis
mises a jour par le magasin

page "accueil" :
    titre "Shop"
```

Google Play asks for the person's approval, downloads in the background, and the new version is
installed when the application closes or the next time it opens, never in the middle of typing.
After a refusal, the same version is offered again only after seven days. Published with priority 4
or 5 (`inAppUpdatePriority`, in the Google Play API), an urgent fix takes the whole screen.

On iPhone and iPad, the App Store updates by itself: the sentence changes nothing there. Gradual
rollout is set in both stores when publishing. Both sentences can live together: `depuis` for
computers, `par le magasin` for Android.

The line `erreurs pendant 5 secondes` in the `site :` block sets how long the
site's errors stay on screen: the ones you write without a duration and the ones
Humalis shows by itself, such as a failed read. It ranges from 1 to 60 seconds;
without it, errors stay 8 seconds. Below 4 seconds, many people won't have time to read: the choice is yours. A
`pendant` written on a message takes priority,
and a message with a button keeps enough time to click (6 seconds, 12 for
« Réessayer »).

---

## 30. Components and multi-file projects

### A Humalis component

A component (`composant`) is a reusable piece of page. Its name starts with a
capital letter.

```humalis
composant "Card" :
    parametre name
    parametre price
    texte name
    texte "{price} €"

page "shop" :
    titre "Shop"
    Card avec name "Book" et price 12
    Card avec name "Pen" et price 2
```

`parametre` declares a value the component receives. It reads as it would in the page: a number is formatted
("1,440"), a `date` field shows as a date, and a list keeps its fields (`points dont memoire n'est pas rien`).

### A JavaScript module

To use a JavaScript library (Three.js for 3D, GSAP…), write a module. It
receives the element to draw in and its properties, and returns a function that
cleans up when the page is left (web and desktop):

```humalis
utiliser module "Scene3D" depuis "./modules/Scene3D"

page "home" :
    Scene3D avec couleur "#c1e928"
```

```js
export default function Scene3D(element, properties) {
  // draw in "element"
  return () => {
    // clean up
  };
}
```

The module is loaded separately and its packages are added to the project. When
a property changes, it is restarted. If it can update itself, it returns
`{ mettreAJour(properties) { … }, detruire() { … } }`.

The module can import its own files (`import './mon-badge.js'`): code (`.js`, `.mjs`, `.ts`),
style (`.css`) or data (`.json`), next to it or in its subfolders. They are copied with it. A file
outside its folder, or an image, is refused at compile time.

A package's version is pinned in a `package.json` next to the module (or higher up, up to the
Humalis file's folder): `{ "dependencies": { "cobe": "0.6.3" } }`. Without a written version, npm
would take the latest, which may no longer work: the command says so.

### A JavaScript library

To call a JavaScript library that computes without drawing (turning Markdown into
HTML, reading a file format, a rules engine), declare its functions with
`utiliser bibliotheque … depuis web`, like a C library:

```humalis
utiliser bibliotheque "marque" depuis web "marked" :
    fonction en_html avec texte (texte) rend texte depuis "parse"

page "notes" :
    variable rendered = ""
    titre "Notes"
    champ code "Note"
    bouton "Preview"
    vue document rendered avec description "Note preview"
    quand l'utilisateur clique sur "Preview" :
        essayer :
            changer rendered par en_html(champ "Note")
        si erreur :
            afficher erreur "Preview failed: {raison}"
```

- The address, after `depuis web`: `"/tools/x.js"` (a file the site serves: put it
  in the generated project's `public/`), `"./tools/x.js"` (a file next to the
  program, copied into the site) or a package name (`"marked"`, added to the
  project; pin its version in a `package.json` next to the Humalis file). Never
  another site's address.
- The library is loaded on the first call, once; a site address is never bundled
  with the pages. A failed load is retried on the next call.
- Types: `texte`, `nombre` (`nombre entier`), `booleen`, `liste de …`, declared
  `type`s, and `ou rien`. A record is sent with its field names. What the
  function returns is checked on arrival; a mismatch, an unreachable library or
  an exception lands in `si erreur :`, with `raison`.
- The call waits: write it in an event or a function, and keep its result in a
  variable.
- Web, static site (site address only) and desktop. Apple, Android, Windows, the
  server, the program and the machine (`humalis lancer`) refuse it with the line.
- The compiler is called this way in a browser: `dist/navigateur.js` exports
  `compilerEnDocument(source)`, which returns `{ document, messages }` (the
  generated site as a single document, and the messages with their line).

### A hand-written native view

When Humalis cannot draw something yet, write that piece in the platform's own
language: Swift for iPhone, iPad and Mac, Kotlin for Android, C# for Windows. No embedded
browser: each app stays native. One line gives the view for each platform:

```humalis
utiliser composant "Carte" sur apple "./natif/Carte.swift" et sur android "./natif/Carte.kt" et sur windows "./natif/Carte.cs"

page "accueil" :
    Carte avec titre "Coffee" et prix 3.5
```

On Apple, a SwiftUI view with the component's name:

```swift
import SwiftUI

struct Carte: View {
    let titre: String
    let prix: Double
    var body: some View { Text("\(titre): \(prix) €").font(.title) }
}
```

On Windows, a WPF class with the same name (a `UserControl`, or any other element):

```csharp
using System.Windows.Controls;

namespace MyViews;

public class Carte : UserControl
{
    public Carte(string titre, double prix, bool promo = false)
    {
        Content = new TextBlock { Text = $"{titre}: {prix:0.00} €", FontSize = 22 };
    }
}
```

The page's properties are passed by name: `titre` goes to the `titre` parameter.
Text is a `String` (`string` in C#), a number a `Double` (`double`, or `int`), true or
false a `Bool` (`bool`). A C# parameter with a default value may be left out of the
page. On Windows, the view is created again when a value it receives changes. An
unknown property, or a missing parameter, is reported at compile time.

On Android, a `@Composable` function with the same name, in a `.kt` file that Humalis
places in the app's package (no `package` line to write):

```kotlin
@Composable
fun Carte(titre: String, prix: Double, promo: Boolean = false) {
    Column { Text(titre, style = MaterialTheme.typography.titleLarge); Text("%.2f €".format(prix)) }
}
```

A platform without its view stops with the line to add: here, the website has no
"Carte". For the website, write the component in Humalis
(`composant "Carte" :`), or a JavaScript module: `utiliser module "Carte" depuis
"./modules/Carte.js"`, followed by the same `sur …`.

A view that opens the microphone, the camera, the position or speech recognition says so, with
its reason. The system shows it to the person before accepting:

```text
utiliser composant "Dictation" sur apple "./native/Dictation.swift" et sur android "./native/Dictation.kt" avec microphone "To write what you say." et parole "To read your voice."
```

- The four accesses: `microphone`, `camera`, `position` and `parole` (speech).
- On Apple, Humalis writes the reason and adds the entitlement the Mac asks for. Without them,
  the system closes the app on the first try.
- On Android, it adds the permission. The view itself asks the person.
- On Windows, a desktop app has nothing to declare.

The libraries for these views are added at the top of the file: `paquet swift
"https://…" version "1.2"` for Apple (see above), `paquet windows "Humanizer.Core"
version "2.14.1"` for Windows (NuGet), `paquet android "io.coil-kt:coil-compose"
version "2.7.0"` for Android (Gradle).

### App-only forms

Beyond its pages, an app lives elsewhere on the device: a widget on the home screen, an
activity on the lock screen, a tile in quick settings, a keyboard, a Siri command… Each is
written at the top of the file, in one sentence. What shows is written like a page; what
acts, like an event.

```humalis
variable solde = 120 avec partagee

widget "solde" avec taille petite vers "compte" :
    titre "Balance"
    texte "{solde} €"
    actualiser toutes les 30 minutes

activite en direct "livraison" :
    titre "Order on its way"
    texte "Arriving in 10 minutes"

raccourcis de l'icone :
    raccourci "My account" vers "compte" avec icone "utilisateur"

commande vocale "My balance" :
    dire "Your balance is {solde} €"

tuile "Clock in" avec icone "horloge" :
    afficher "Clocked in"

clavier "Quick replies" :
    touche "Thanks" ecrit "Thank you very much!"

page "compte" :
    titre "Account"
    bouton "Track my order"
    quand l'utilisateur clique sur "Track my order" :
        commencer activite "livraison"
```

| Sentence | What it is | Platforms |
|---|---|---|
| `widget "…" :` | a widget (`avec taille petite`, `moyenne`, `grande`; `vers "page"`; `actualiser toutes les 30 minutes`, 15 at least) | iPhone, iPad, Mac, Android |
| `page "…" dans la barre du systeme avec icone "…" :` (`et nombre reste`: a shared variable, written next to the icon; zero shows nothing; not with Electron) | the Mac menu bar, the notification area | Mac, Windows, Linux |
| `quand on partage vers l'application :` | other apps' Share button (`partage.texte`, `partage.lien`, `partage.fichier`) | iPhone, Mac, Android, Windows |
| `page "…" sur montre :`, `page "…" sur tele :` | the watch app, the TV app | Apple Watch, Wear OS, Apple TV, Android TV |
| `clavier "…" :` with `touche "…" ecrit "…"` | a custom keyboard | iPhone, iPad, Android |
| `activite en direct "…" :`; `commencer activite`, `terminer activite` | the lock screen and Dynamic Island; the server updates it with `mettre a jour activite "…" pour commande.client` | iPhone, Android |
| `raccourcis de l'icone :` with `raccourci "…" vers "page"` | long press on the icon (four at most) | iPhone, Android, Windows |
| `commande vocale "…" :` (with `dire "…"`), or `… vers "page"` | Siri, Shortcuts, Google Assistant; `{produit}` in the sentence becomes a variable | iPhone, Mac, Android |
| `quand on ouvre un fichier ".csv" ou ".pdf" :` | "Open with…" (`fichier.nom`, `fichier.type`, `fichier.contenu`) | all apps |
| `lancer au demarrage de l'ordinateur` (`avec discret`) | the app starts with the computer | Mac, Windows, Linux |
| `… et boutons "Accepter" et "Refuser"` (server); `quand l'utilisateur touche "Accepter" dans une notification :` | answer without opening the app (three buttons at most) | iPhone, Android, Windows |
| `recherche du systeme :` with `produits avec titre nom et texte description vers "produit"` | Spotlight, the phone's search | iPhone, Mac, Android |
| `tuile "…" :` | Android quick settings, Control Center | Android, iPhone |
| `mini application "…" :` with `page "…"` | an App Clip, no install | iPhone |
| `voiture "…" :` with `liste … avec titre …` | CarPlay, Android Auto, with Apple's and Google's approval | iPhone, Android |
| `menu clic droit "…" pour les fichiers ".jpg" :` | right click in Explorer and Finder | Windows, Mac, Linux |

On a target where a form makes no sense (a widget on the website), it is ignored, and the
compiler says so once. These forms are written target by target: where a form is planned
but not produced yet, compilation stops and says where it is available.

#### On Apple

The Xcode project stays single: the forms add their targets to it (widgets, share, keyboard,
Apple Watch, Apple TV, App Clip), which reuse the app's pages and shared variables. Compile
with `--equipe`: values go from the app to its widgets and extensions through an app group,
which only a team can open. Only the
values a form reads are copied there; the others stay in the app. Widgets only receive the code
and images they use: they add very little to the size of the app.

| Form | On Apple | Limit |
|---|---|---|
| widget | WidgetKit, small, medium and large; in a drawn app it follows the project's CSS, light and dark (`.humalis-widget` is its block, `100vh` its height); redrawn as soon as a shared variable changes | at least 15 minutes between refreshes |
| system bar | `MenuBarExtra` on Mac; the small window takes the height of its page | Mac only |
| share received | share extension, iPhone and Mac | on iPhone, read when returning to the app |
| watch, TV | watchOS app bundled in the iPhone app; tvOS app (`-scheme …Tele`) | no clipboard, share sheet or external link |
| keyboard | keyboard extension, with the globe to switch keyboards | iPhone and iPad |
| live activity | ActivityKit: lock screen and Dynamic Island; with the server, updated through APNs | iPhone |
| icon shortcuts | `UIApplicationShortcutItems` | iPhone and iPad |
| voice command | App Intents and `AppShortcuts`; `dire` is Siri's answer, elsewhere the device's voice | Siri asks for a `{…}` right after the phrase |
| file opened | document types, read in place | |
| startup | `SMAppService`; `discret` closes the window at startup. With a page in the system bar, the app stays there: without a window, it leaves the Dock; ⌘Q closes its windows; "Quit", under the icon, stops it | Mac only |
| notification buttons | categories `humalis.boutons.Accepter\|Refuser` | |
| system search | Core Spotlight, on the title | |
| tile | Control Center `ControlWidget` | iOS 18 or later |
| mini application | App Clip | one per app |
| car | CarPlay, one list per screen | entitlement to request from Apple (see `LISEZMOI.md`); Xcode 16's Simulator already has it, Device Hub (Xcode 27) needs a real iPhone |
| right-click menu | Finder service (Quick Actions) | Mac, after a first launch from Applications |

#### On the desktop (Electron, Linux included)

With `--cible linux` (Electron, which also runs on Mac and Windows):

| Form | Mac | Windows | Linux |
|---|---|---|---|
| `page "…" dans la barre du systeme` | an icon in the menu bar; a click opens the page in a small window, a right-click shows the Open / Quit menu | the notification area, the same way | a status icon (on GNOME, with the AppIndicator extension); a click opens the menu |
| `quand on ouvre un fichier` | "Open With", or the file dropped on the icon | "Open With" (registered by the installer) | "Open With" with the .deb package, built when the `site` block has an `adresse` |
| `lancer au demarrage de l'ordinateur` | login items | the user's Run key | `~/.config/autostart` |
| `menu clic droit` | missing: the Finder needs a Finder extension, which only the Apple target produces (the compiler says so) | File Explorer (user keys, removed on uninstall) | Dolphin, Nemo, and Nautilus under "Scripts" |

Launch at startup is set the first time the installed app opens; the "Lancer au démarrage de
l'ordinateur" checkbox, in the app menu and the icon menu, removes it or sets it back. With
`avec discret`, the app starts with no window, in the system tray. A file opened while the app is
running goes to the window already open; its actions run, then the app goes back to the page you
were on (unless they change page). Opening files and the right-click menu need the Humalis engine
(the default).

### A light vibration on touch

```humalis
vibration legere au toucher

page "accueil" :
    titre "Hello"
    bouton "Order"
    quand l'utilisateur clique sur "Order" :
        afficher "On its way"
```

`vibration legere au toucher` is written once, at the top of the application. Every button, link or
card that answers is then felt under the finger, on iPhone and on Android; a disabled button, a
swipe or an empty spot does not vibrate. The device's own vibration setting decides: people who
turned it off feel nothing. No effect on iPad, Mac, Windows and the website. For a single vibration
at a precise moment, use `vibrer`.

### Pages kept on the device

An application feels instant when its pages appear without waiting for the server. One
sentence, at the top of the program, is enough:

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil :
    preparer "accueil", "commandes"
    jamais "codes"

page "accueil" :
    titre "Accueil"

page "commandes" :
    titre "Commandes"
    variable commandes = []
    quand la page se charge :
        envoyer requete vers "commandes" de la source "atelier" dans commandes
    pour chaque c dans commandes :
        texte c.numero

page "codes" :
    titre "Codes"
```

- What a page read when it opened stays on the device. On the next visit it appears at once,
  with no waiting indicator; the server answers behind, and the screen only changes if the
  answer has changed.
- `preparer` lists the pages to load ahead of time, even ones never opened, in that order: one
  read at a time, when the application is quiet. Nothing is sent in data saver mode, or when
  the battery is almost empty. A page `avec parametre` is not prepared: it is kept from its
  first opening.
- `jamais` lists the pages of which nothing stays. Alone, without a colon, the sentence keeps
  every page and prepares none.
- Offline, or when the server is down, pages show what they have kept, and a message says when
  it dates from.
- After something is sent (a deleted record, a form), the page gives the server time to answer
  before showing what it had kept.
- A button that reads the server, and `recharger`, always ask for a fresh answer.
- `relire apres` (read again after) gives how long a revisited page asks the server nothing.

What was read is encrypted, stored per account, and erased on sign-out or when the account
changes. A withdrawn right or a deleted record erases what was kept. A `Cache-Control: no-store`
answer, the sign-in routes and reads from an API without a session are never kept. At most 400
reads and 40 MB remain, for 30 days.

The sentence applies to iPhone, iPad, Mac, Android and Windows applications. On the website, a
page already shows the last known answer of a source while the tab is open.

To avoid calling the server on every visit, give a duration. `relire la page` (read the page
again) forces it:

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil :
    preparer "commandes"
    relire apres 30 secondes

page "commandes" :
    titre "Orders"
    variable commandes = []
    bouton "Refresh"
    quand l'utilisateur clique sur "Refresh" :
        relire la page
    quand la page se charge :
        envoyer requete vers "commandes" de la source "atelier" dans commandes
    pour chaque c dans commandes :
        texte c.numero
```

- The duration is yours, from one second to 24 hours: `30 secondes`, `5 minutes`, `1 heure`. It
  applies to every page, in the applications and on the website.
- Revisited before that, the page shows what it kept and asks nothing. Revisited later, it shows
  it too, and the server answers behind.
- After something is sent, the page always asks again, even before the duration is over.
- `relire la page` loads the open page and its components again, with fresh answers; the screen
  keeps what it shows meanwhile. It is written in an event, with or without kept pages.

With `pages gardees sur l'appareil`, the application notices by itself that the server can no
longer be reached, even while someone is using it. There is nothing to write:

- The device has no network at all: offline at once. Otherwise it takes three failures in a row
  without an answer, within thirty seconds. Calls that fail together count as one. A refusal from
  the server is an answer; a relay answering 502, 503 or 504 in its place is not.
- From the first failure, a small question goes to the server after one second, then after three.
  A real outage therefore shows in about five seconds; a short gap does not show at all.
- Offline, each page shows at once what is kept, without waiting. The question goes again after
  5 seconds, 15 seconds, then every 30; and at once when the network is back or when the person
  returns to the application. Nothing is sent in the background.
- On return, the kept changes leave first, then the open page is read again, once. The message
  stays at least five seconds, so that it does not flicker.

On the website and in the desktop application, this applies to a `session astratra` source.

The application then shows a message: “The server is not answering. Data from …”. To say it your
own way, write `si hors ligne :` (“if offline”). The message no longer shows:

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil

page "accueil" :
    titre "Home"
    si hors ligne :
        si derniere lecture est rien :
            texte "Offline"
        sinon :
            texte "Offline · last read at {heure de derniere lecture}"
```

- `si hors ligne :` is true when the server no longer answers; `sinon :` is its opposite. The
  condition can be written wherever a test can: `"gris" si hors ligne sinon "noir"`.
- `derniere lecture` (“last read”) is the moment of the last successful read, to the minute. It is
  the same on every page. It is `rien` (“nothing”) if the server never answered, and is erased with
  the session.
- Both require `pages gardees sur l'appareil`.
- On the website, a reserved page opened during the outage waits for the server before showing. The
  message stays for that page only: it cannot say anything yet.

### Changes made offline

Someone changes their name in a tunnel, or reads a notification while the server is down: the
screen changes at once, and the change leaves when the server is back. Change the screen first,
then end the request with `hors ligne`:

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra
    donnee personne :
        nom : texte
    donnee dossier :
        profil : personne
    donnee avis :
        titre : texte
        lue : booleen
    route "profil" :
        lire un dossier
        modifier personne
    route "avis" :
        lire une liste de avis
    route "avis/:id/lue" :
        creer avis

pages gardees sur l'appareil

page "accueil" :
    titre "Mon profil"
    variable compte = rien
    variable avis_recus = []
    quand la page se charge :
        envoyer requete vers "profil" de la source "atelier" dans compte
        envoyer requete vers "avis" de la source "atelier" dans avis_recus
    si compte n'est pas rien :
        texte compte.profil.nom
        champ "Nom"
        bouton "Enregistrer"
        quand l'utilisateur clique sur "Enregistrer" :
            calcul moi = compte.profil
            changer compte.profil.nom par champ "Nom"
            modifier moi dans "profil" de la source "atelier" avec nom = champ "Nom" hors ligne
    pour chaque recu dans avis_recus :
        texte recu.titre
        bouton "Lu"
        quand l'utilisateur clique sur "Lu" :
            changer recu.lue par vrai
            envoyer requete vers "avis/{recu.id}/lue" de la source "atelier" hors ligne
```

- The change stays on the device, even with the application closed. Reopened without a network,
  the kept pages show the new value, everywhere this record appears: a list, a profile, a home page.
- Humalis remembers what the event changed on the screen **before** sending: a field of a record
  read from the API, a record added to or removed from a list, a counter. A function has its own
  memory: it changes the screen and sends by itself.
- When the server is back, what is waiting leaves first, in the order of the gestures, and pages
  are read again afterwards: the old value does not come back, even for a moment.
- Only a cut puts a request on hold (no answer, or a relay answering 502, 503 or 504 in place of
  the server). A refusal is shown, and the page reads what the server says. A server error on
  return (500) is tried eight times, further and further apart, then told.
- Each request belongs to the account that made it. Someone else signs in: nothing leaves in their
  name, and nothing shows on their side. The first person returns: their requests leave. After
  30 days they are erased, and the person is told.
- Only the addresses written `hors ligne` in the program can leave the queue. In applications it is
  encrypted, with the key in the system's vault; in a browser it is stored per account and is not
  encrypted. A typed password and a `memorisee en secret` variable never enter it: Humalis refuses
  `hors ligne` on such a request. When the account is deleted, its queue goes with it.

A request can arrive twice, when its answer is lost on the way. It therefore always carries the
same key, in the `Idempotency-Key` header: an API that reads it does the work only once. If yours
does not, keep `hors ligne` for what can be redone without effect (a name, a setting, “read”),
never for a payment, an order or a message. On a website calling an API at another address, the
API must also allow this header.

`hors ligne` with an existing API works on the website, the desktop application, iPhone, iPad, Mac,
Android and Windows, with `envoyer requete`, `modifier` and `supprimer`. `supprimer tout` is not
kept: by then the list may hold what the person has never seen.

### Data on the device

Local data lives in a real database on the device (SQLite in apps, IndexedDB in the browser):
it stays there without a network and after a restart. In pages, it reads and changes like a list.

```humalis
serveur "boutique" :
    donnee note :
        titre : texte
        lu : booleen
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

donnee locale notes avec chiffree :
    titre : texte
    lu : booleen
    synchronisee avec "notes"

page "accueil" :
    titre "Notes"
    pour chaque n dans notes :
        texte n.titre
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        ajouter fiche avec titre "New" et lu faux a notes
```

`avec chiffree` encrypts the database. On Apple, Android, Windows and the desktop app, the key is kept
in the system vault. In a browser, the key stays in the browser itself: encryption protects a copy of
the disk, not against a script of the page nor against someone who opens the same browser profile; what
is waiting to be sent is not encrypted there. For sensitive data, prefer a native app, or keep it on
the server.
`synchronisee avec "notes"` links it to a server route: changes made offline leave when the
network returns, deletions follow, and on a conflict the most recent change wins. Each record's
identifier is managed by the database.

Each account has its own database on the device: once signed out, its records leave the page, and
what is waiting to be sent stays with that account. The fields of the local data must be those of
the server's data, with the same types. Each change goes back through the route: its rights and
checks apply, and a refused change is undone on the device, with a message. The most recent change
is decided record by record, by the server's clock, even if the device's time is wrong.

| Target | Database | Encryption key | When the network returns |
| --- | --- | --- | --- |
| web, desktop | IndexedDB | WebCrypto, non-extractable | on reopening and when the network returns, page open |
| Apple | SQLite | Keychain | app open |
| Android | SQLite | Android Keystore | even with the app closed (WorkManager) |
| Windows | SQLite | DPAPI | app open |

On the server, a deletion stays known for 180 days (`HUMALIS_SYNCHRO_JOURS`). A device away for longer
starts again from the server's data, without losing what it has not yet sent.

### Passwordless sign-in and the six-digit code

In the server, two lines open these doors on top of email and password:

```humalis
serveur "boutique" :
    connexion par cle d'acces
    double authentification
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

page "compte" :
    titre "Compte"
    bouton "Ajouter une clé"
    quand l'utilisateur clique sur "Ajouter une clé" :
        ajouter cle d'acces
```

In pages, `se connecter par cle d'acces` opens sign-in with Face ID, Touch ID or Windows
Hello; `ajouter cle d'acces` adds a key to the signed-in account; `activer double authentification`
shows the QR code to scan in an authenticator app. The six-digit code is then asked for
automatically after the password.

Turning on the code or adding a passkey asks for the password again. The activation screen gives ten
single-use recovery codes. Five wrong codes close the account for fifteen minutes. A passkey does not
ask for a code: it already counts as two proofs. Signing in with Google or Apple does, just like the
password: the same window opens, except on a trusted device.

On the server, `ENCRYPTION_KEY` is required for the six-digit code, and `WEBAUTHN_ALLOWED_ORIGINS` gives
the site's addresses: the first one sets the passkeys' domain.

#### Codes by email or text message, and trusted devices

The six-digit code can also arrive by email or text message. In the server, list the methods on offer,
separated by `et`; each person then picks their own:

```humalis
serveur "boutique" :
    emails
    double authentification par application et email et sms
    appareils de confiance pendant 30 jours
    code avant de changer le mot de passe
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

page "securite" :
    titre "Sécurité"
    bouton "Protéger mon compte"
    quand l'utilisateur clique sur "Protéger mon compte" :
        activer double authentification
```

`double authentification` on its own offers only the authenticator app. `activer double authentification`
then opens the list of methods, with a button for each. At sign-in the code is sent automatically, and
the person can ask for another one, switch method or give a recovery code. A code that is sent works
once and lives ten minutes; at most three sends and five wrong codes per quarter of an hour.

`appareils de confiance pendant 30 jours` (1 to 90) adds a box to the code screen: whoever ticks it no
longer has to give a code on that device. In an app, Face ID, Touch ID, a fingerprint, Windows Hello or
the device's code also reopens an expired session. A copied device is refused, and the account's
sessions are closed. Changing the password forgets the devices.

`code avant de changer le mot de passe` emails a code before the change, then tells the person once it is
done. The pages have nothing to add: the code window opens by itself.

The email code and the password line need `emails`. Text messages go through the service of your choice,
set on the server; without an address, text messages are not offered:

| Setting | What it gives |
| --- | --- |
| `HUMALIS_SMS_ADRESSE` | the address of the service that sends the messages |
| `HUMALIS_SMS_AUTORISATION` | the `Authorization` header it asks for |
| `HUMALIS_SMS_FORMAT` | `json` (default) or `formulaire` (a form) |
| `HUMALIS_SMS_CHAMP_NUMERO`, `HUMALIS_SMS_CHAMP_TEXTE` | the names of the two fields it expects |
| `HUMALIS_SMS_CHAMPS` | its fixed fields (`key=value&key=value`) |
| `HUMALIS_SMS_PAR_JOUR` | the daily cap on sends (200 by default) |

What passkeys need, target by target:

- **Web**: a site on https (or `localhost` during development).
- **Desktop (Electron)**: on a Mac, Touch ID (or the session password) unlocks a key kept in the
  Mac's chip (Secure Enclave), which is not synced through iCloud; on macOS 26 or later it is hybrid
  (a second key, ML-DSA-65, also in the Secure Enclave: see "Post-quantum"); on Windows, Windows Hello. Not on
  Linux yet. `WEBAUTHN_ALLOWED_ORIGINS` starts with the domain of the keys.
- **Apple**: `--serveur https://…`, `--equipe`, and `WEBAUTHN_APPLE_APP` on the server, which publishes
  the domain association file.
- **Android**: a domain on https, `WEBAUTHN_ANDROID_APP` on the server (the package name, then the
  signing fingerprints), and a Google account on the device.
- **Windows**: Windows Hello set up on the machine, with no MSIX package.

### Several files

A large project is split into several files. At the top of the main file:

```humalis
utiliser fichier "./cart.humalis"
utiliser fichier "./catalogue.humalis"

page "home" :
    titre "Home"
```

Everything those files contain (pages, components, shared variables,
functions) joins the project. `humalis nouveau` already organises files this
way. A file can also live in the folder above: `utiliser fichier "../commun.humalis"`.
Functions are shared too, those that return a value and those that perform actions (`vider_panier()`).

The server also splits into several files. Each one repeats its name, then writes its part:

```humalis
# File serveur/socle.humalis
serveur "ecole" :
    roles directeur et enseignant
    donnee classe :
        nom : texte
    route "classes" :
        connecte peut lire classe
        seul directeur peut creer classe

# File serveur/eleves.humalis
serveur "ecole" :
    donnee eleve :
        nom : texte
        classe : texte
    route "eleves" :
        directeur et enseignant peuvent lire eleve
        seul directeur peut creer eleve

page "accueil" :
    titre "The school"
```

The same name means the same server: Humalis brings its pieces together. A role declared in one
file works in the others, and a route can read a data type written elsewhere. What is written
only once (`documentation de l'api`, `invitations`, `inscription libre`…) stays unique: Humalis
says where it is already written. Two different names make two servers (see “Several services” in
the server chapter).

---

## 31. Testing in Humalis

A `*.test.humalis` file describes what a person does and what they should
see. `humalis tester` runs them in a real browser.

```humalis
page "home" :
    titre "Welcome"
    bouton "Say hello"
    quand l'utilisateur clique sur "Say hello" :
        afficher "Hello!"

test "the button says hello" de page "home" :
    verifier que texte "Welcome" est visible
    cliquer sur "Say hello"
    verifier que texte "Hello!" est visible
```

The other steps: `remplir champ "email" avec "…"` (fill a field), `aller vers
"cart"` (go to a page), `verifier que champ "email" vaut "…"` (a field's
value), `verifier que page est "cart"` (the current page) and `verifier que
texte "…" est absent` (a text is not shown).

---

## 32. Commands

| Command | Role |
|---|---|
| `humalis nouveau <name>` | creates a project |
| `humalis --version` | shows the installed version (`humalis --help`: the usage) |
| `humalis developper` | runs the site and recompiles it on every save |
| `humalis lancer <file>` | runs a file right away, in memory, with all its services, installing nothing |
| `humalis compile <file> --cible programme --sortie <folder>` | builds a command-line program (`programme.mjs`) from the `programme :` block |
| `humalis profiler <program.humalis> [-- <arguments>]` | runs the program under Node's profiler and says where the time goes, in Humalis lines |
| `humalis compile <file> --cible programme --natif --sortie <folder>` | the same program in C (`programme.c`), compiled by the machine's C compiler; `--wasm` instead of `--natif`: in WebAssembly; `--sans-construire`: the code only |
| `humalis compile <file> --cible <target> --sortie <folder>` | generates a target's project |
| `humalis compile <file> --cible serveur --sortie <folder> --service <name>` | in a project in services, produces only that service |
| `humalis verifier <file>` | shows errors and warnings |
| `humalis verifier <file> --exigeant` | treats accessibility, translation and publication warnings as errors (before going live) |
| `humalis verifier <file> --cible web --statique` | also says what this target would refuse or ignore, without writing anything |
| `humalis peser <application>` | says what a built application weighs, and what changed |
| `humalis verifier <file> --json` | the same messages as JSON, with a stable code, for AI agents |
| `humalis formater <file>` | reformats the file |
| `humalis tester` | runs the `*.test.humalis` tests |
| `humalis packs` | says whether the Astratra packs have updates |
| `humalis editeur --stdio` | the language server, which your editor starts by itself (see "In your editor") |

For the web (with or without `--statique`), `--adresse https://…` gives the site's final address
(sitemap, share links). For Linux, Apple, Android and Windows, `--serveur https://…` gives the address
of the server the application calls.

`--cible apple` generates an Xcode project in SwiftUI: a single native application
for iPhone, iPad and Mac, with no embedded browser (Xcode 16 or later; it runs on
iOS 17 and macOS 14 and later). To sign it, add
`--identifiant com.example.application` and `--equipe ABCDE12345`.

`--cible android` generates a native Android project, in Kotlin and Jetpack Compose,
built by Gradle: no embedded browser and no JavaScript. The application runs on
Android 8.0 and later. Open the folder in Android Studio, or build it with
`gradle assembleDebug`. `--identifiant com.example.application` sets its identifier.

`--cible windows` generates a .NET project in C# and WPF: a native application for
Windows 10 and 11, with no embedded browser. It builds with the .NET 10 SDK, on
Windows but also on macOS or Linux (`dotnet build`), and publishes as a single `.exe`
file (see "The Windows application" in chapter 33).

With `humalis developper`, every element of the page carries its Humalis
file and line: in the browser's inspector, a heading shows for example
`data-humalis-source="pages/accueil.humalis:12"` (the path starts from the
main file, the line is the one in that file). Hold the Alt key (Option on
Mac) and hover over an element: a small label shows the same reference next
to the cursor. `humalis compile` adds none of this: the published site stays
identical.

Compilation writes only the `Humalis` mark, with no version and no data: `<meta name="generator" content="Humalis">` in the `<head>` of HTML pages, `HumalisGenerator` in `Info.plist` on Apple, `dev.humalis.generator` in `AndroidManifest.xml` on Android, and `AssemblyMetadata` (`Generator`) in the Windows project.

### Error messages

Messages are in French, with the line number, and often suggest the fix:

```
Erreur, ligne 3 : le texte utilise {totl}, mais la variable « totl » n'est pas déclarée. Peut-être « total » ?
```

(Error, line 3: the text uses {totl}, but the variable "totl" is not
declared. Perhaps "total"?)

The "Humalis" VS Code extension shows them as you type, with highlighting,
completion and hover help.

### For AI agents: `--json`

`humalis verifier boutique.humalis --json` (and `humalis compile … --json`) writes the messages as JSON on standard
output, and nothing else; the exit code does not change, and without `--json` nothing changes.

```json
{
  "version": 1,
  "fichier": "boutique.humalis",
  "ok": false,
  "diagnostics": [
    {
      "fichier": "boutique.humalis",
      "ligne": 3,
      "colonne": null,
      "gravite": "erreur",
      "code": "HUM-0065",
      "message": "le texte utilise {totl}, mais la variable « totl » n'est pas déclarée. Peut-être « total » ?",
      "correction": { "remplace": "totl", "par": "total" }
    }
  ]
}
```

- `code`: a stable code per message (`HUM-0065`), the same from one version to the next. Two different messages
  never share a code; a retired code is never given again.
- `colonne` (column) is `null` when Humalis does not know it.
- `correction` is there only when Humalis knows it for certain: replace `remplace` with `par`, the first time it
  appears on the line. Only for a misspelt name close to a known one, indentation (a tab, or one space too many or
  too few) and an old form (`ia par anthropic` → `ia`). Elsewhere, no correction.
- `ok` is true when there is no error; it follows the exit code. With `--exigeant`, accessibility, translation and
  publication warnings are errors there.
- Messages from the command itself (a file not found, a share image too small) are in the report too; `ligne` is 0
  when the message concerns the whole file.

The language server (`humalis editeur --stdio`) gives the same code to each diagnostic.

### In your editor

Humalis works in almost every editor. Each one shows errors as you type,
hover help, completion, go to declaration, the file outline and
formatting.
They all rely on `humalis editeur --stdio`, the language server installed
with Humalis (`npm install -g humalis`).

| Editor | What you need |
|---|---|
| VS Code, Cursor, VSCodium, Windsurf | the "Humalis" extension from the extension store (VS Code Marketplace, or Open VSX) |
| IntelliJ IDEA, Android Studio, WebStorm, Rider, PyCharm (2025.3 and newer) | the "Humalis" plugin from the JetBrains Marketplace |
| Zed | the extension in the `editeur/zed` folder of the Humalis GitHub repository, with *zed: install dev extension* |
| Visual Studio 2022 and 2026 | the "Humalis" extension from the Visual Studio Marketplace |
| Neovim, Helix, Emacs, Sublime Text | the settings in the `editeur` folder of the Humalis GitHub repository |

**Neovim** (0.11 and later): in `~/.config/nvim/plugin/humalis.lua` (the repository's `editeur/neovim/humalis.lua`, which also sets the indentation and the tree-sitter highlighting):

```lua
vim.filetype.add({ extension = { humalis = 'humalis' } })
vim.lsp.config('humalis', {
  cmd = { 'humalis', 'editeur', '--stdio' },
  filetypes = { 'humalis' },
  root_markers = { 'package.json', '.git' },
})
vim.lsp.enable('humalis')
```

`K` shows the hover, `Ctrl-]` jumps to the declaration, `Ctrl-x Ctrl-o` completes (also after a dot: a type's fields and methods), `gO` shows the outline and `gq` formats.

**Helix** (25.07 and later): in `~/.config/helix/languages.toml` (the repository's `editeur/helix/languages.toml` adds the tree-sitter grammar, to highlight the language's words):

```toml
[language-server.humalis]
command = "humalis"
args = ["editeur", "--stdio"]

[[language]]
name = "humalis"
scope = "source.humalis"
file-types = ["humalis"]
roots = ["package.json"]
comment-token = "#"
indent = { tab-width = 4, unit = "    " }
language-servers = ["humalis"]
```

`hx --health humalis` checks the setup. Space k shows the hover, `g d` jumps to the declaration, Space d lists the errors, Space s shows the outline, `:format` formats; completion opens as you type, and after a dot.

### A command-line program

A file can also describe a program you run in a terminal: the `programme :` block holds its actions, done once,
from start to end.

```humalis
fonction count avec words :
    variable tally = dictionnaire vide
    pour chaque word dans words :
        si word est different de "" :
            si tally a la cle word :
                changer valeur de word dans tally par valeur de word dans tally + 1
            sinon :
                changer valeur de word dans tally par 1
    rendre tally

programme :
    si arguments est vide :
        afficher erreur "Give the file to read."
        quitter avec le code 2
    calcul path = element 1 de arguments
    lire le fichier path dans content
    calcul tally = count(decouper (minuscules de content) par " ")
    pour chaque word dans cles de tally :
        afficher "{word}: {valeur de word dans tally}"
    ecrire en json de tally dans le fichier "tally.json"
    ajouter "read: {path}" au fichier "log.txt"
```

```sh
humalis compile words.humalis --cible programme --sortie words
node words/programme.mjs text.txt
humalis lancer words.humalis -- text.txt     # right away, writing nothing
```

- `afficher "…"` (show) writes a line in the terminal; `afficher erreur "…"`, on the error output.
- `arguments` is the list of texts written after the program's name.
- `lire le fichier path dans content` (read the file … into) puts the whole file, as text, in the variable;
  `ecrire text dans le fichier path` (write … into the file) creates or replaces it; `ajouter text au fichier
  path` (add … to the file) writes at the end, on a new line.
- `quitter avec le code 1` (quit with code) stops the program; without it the code is 0, and an error gives 1
  with its message.
- `programme.mjs` only needs Node: no `npm install`. An error shows its Humalis line
  (« Erreur, ligne 12 : … ») as long as `programme.mjs.map` stays next to the program.

Command-line options are written at the start of the program: `option nom (type) = valeur : "aide"`.

```humalis
programme :
    option sortie (texte) = "resultat.txt" : "le fichier écrit"
    option fois (nombre entier) = 1 : "le nombre de passages"
    option detail (booleen) : "affiche chaque étape"
    afficher "{fois} passage(s) vers {sortie}"
```

- `humalis lancer outil.humalis -- --sortie rapport.txt --detail` (or `--sortie=rapport.txt`) gives them.
  An option `nom_long` is written `--nom-long`.
- A `texte`, `nombre` or `nombre entier` option expects a value; a `booleen` option is written alone.
  Without a default value, an option is required.
- `--aide` shows the help written from the options. An unknown option, or a value that is missing or not a
  number, stops the program with a French message and code 2.
- What is not an option stays in `arguments`; `--` ends the options.

A program can calculate (variables, conditions, loops, functions, lists, text, JSON, dictionaries), show, and
read and write files. Pages, requests and the server can't be written in it yet: the compiler says so, with the
line.

A program also sends requests to a full address (`envoyer requete vers "https://…" dans reponse`),
waits (`attendre`, `en meme temps :`), and reads the machine: `fichiers du dossier "notes"`,
`si le fichier "config.json" existe :`, `environnement "PORT"`, `creer le dossier "x"`,
`supprimer le fichier "x"`, and `lancer la commande "git" avec ["status"] dans resultat` (no shell;
`resultat.sortie`, `resultat.erreur`, `resultat.code`).

```humalis
programme :
    pour chaque nom dans fichiers du dossier "." :
        afficher nom
    calcul port = environnement "PORT"
    creer le dossier "sauvegardes"
    lancer la commande "git" avec ["status", "--short"] dans resultat
    afficher resultat.sortie
```

### File bytes

```humalis
programme :
    lire les octets du fichier "photo.png" dans image
    afficher nombre de image
    afficher element 1 de image
    variable o = octets de "été"
    afficher texte de o
    ecrire image dans le fichier "copie.png"
```

Read and write binary files in a `programme :` block on the programme and C targets. `octets`
is a type for variables, parameters, return values, and fields. On all targets, `octets de` encodes
text as UTF-8 and `texte de` requires valid UTF-8 bytes. `nombre de` counts the bytes.
`element … de` reads an integer from 0 to 255 at a position from 1 to the length.
`empreinte de`, `en base64 de` and `en hexadecimal de` work directly on bytes. `est egal a` and `est different de`
compare their contents. Bytes display like a list of numbers. JSON stores bytes as a list of
integers from 0 to 255. A slot declared as `octets` checks and converts that list when it
receives the result of `lire json`.

### ZIP archives and gzip

```humalis
programme :
    ecrire "été" dans le fichier "note.txt"
    creer l'archive "envoi.zip" avec les fichiers ["note.txt"]
    lire l'archive "envoi.zip" dans archive
    pour chaque entree dans archive :
        afficher entree.nom
        afficher entree.taille
        afficher entree.taille compressee
        afficher entree.dossier
        afficher entree.modifie le
    lire le fichier "note.txt" de l'archive "envoi.zip" dans note
    lire les octets du fichier "note.txt" de l'archive "envoi.zip" dans brut
    variable petit = compresser brut
    variable grand = decompresser petit
    afficher note
    afficher texte de grand
    extraire l'archive "envoi.zip" dans le dossier "sortie"
    creer l'archive "copie.zip" avec le dossier "sortie"
```

`lire l'archive` reads the ZIP directory without decompressing its files. `taille` and
`taille compressee` are byte counts, `dossier` is a boolean, and `modifie le` is the UTC
timestamp read from the archive. The two file-reading phrases return UTF-8 text and bytes
respectively. `compresser` and `decompresser` work on bytes in gzip format.

Create and extract archives in a `programme :` block with the program or native C target.
The latter links with zlib. The server can also read local archives. The reader supports
stored and deflate entries and ZIP64. The writer chooses stored or deflate and emits ZIP64
fields when the ZIP format limits require them.

The reader rejects absolute paths, `..` path components, encrypted archives and inconsistent
sizes. It skips symbolic links and limits the decompressed size, compression ratio and number
of entries. Extraction preserves existing files and reports name conflicts. CBZ and EPUB page
indexing uses the same ZIP reader.

### Networking in a program: TCP, UDP and WebSocket

A program listens on a port, connects to another machine, sends and receives text. Nothing to install:
everything comes with Node.

```humalis
programme :
    ecouter en tcp sur le port 7000 avec client :
        recevoir de client dans ligne
        envoyer "reçu : {ligne}" a client
        fermer client

    se connecter en tcp a "localhost" port 7000 dans connexion
    envoyer "bonjour" a connexion
    recevoir de connexion dans reponse
    afficher reponse
    fermer connexion
    arreter d'ecouter le port 7000
```

- `ecouter en tcp sur le port 7000 avec client :` opens the port, then the program goes on: the block
  serves each client on its own, when it arrives. At the end of the block, the connection closes. An error
  in the block is written with its line and only closes that client.
- A TCP message is a line of text: `envoyer` adds the line break, `recevoir` reads up to the next one (so
  a line break inside the text splits it into two messages). A line is one megabyte at most.
- `recevoir de connexion dans reponse` waits for the next message; `reponse` is `rien` when the other side
  has closed: `tant que ligne est different de rien :` serves a client to the end.
- `client.adresse` and `client.port` say where the client comes from.
- The program stays open while a port is listening; `arreter d'ecouter le port 7000` frees it,
  `quitter avec le code 0` closes everything.

With UDP, each message arrives on its own, with no connection:

```humalis
programme :
    ecouter en udp sur le port 7001 avec message :
        afficher "{message.texte} venu de {message.adresse}"
        repondre "bien reçu" a message

    envoyer "bonjour" en udp a "localhost" port 7001 dans reponse
    afficher reponse
    envoyer "sans réponse" en udp a "localhost" port 7001
    arreter d'ecouter le port 7001
```

With `dans reponse`, the answer is awaited for 5 seconds at most (otherwise `reponse` is `rien`); without
`dans`, the message leaves without waiting. A UDP message carries 65,507 bytes at most.

A program also connects to a WebSocket, with a full `ws://` or `wss://` address; the same `envoyer`,
`recevoir` and `fermer` as with TCP, and a message is a text message:

```humalis
programme :
    se connecter en websocket a "ws://localhost:5173/ws/partie" dans connexion
    recevoir de connexion dans accueil
    afficher accueil
    envoyer "coucou" a connexion
    fermer connexion
```

A refused connection, a port already taken or an unknown machine stop the program with their line:
`Erreur, ligne 7 : « se connecter en tcp » : personne n'écoute sur localhost:7000.` (or `essayer :`
catches them). Networking is written in the `programme :` block only: a page, a function or an app
refuses it, with the line.

### Profiling a program

`humalis profiler` runs the program under Node's profiler, then says where the time goes, in Humalis
lines:

```sh
humalis profiler calcul.humalis -- donnees.csv
```

```
Profil de calcul.humalis : 89 ms mesurées, mémoire au plus haut 87 Mo.
  Le programme Humalis : 70 ms (79 %) ; le ramasse-miettes : 8,8 ms ; Node (démarrage, attente) : 10 ms.

Les fonctions, de la plus coûteuse à la moins coûteuse :
  programme (calcul.humalis:12)    70 ms en tout (100 %), 51 ms en propre, 1 appel
  somme_carres (calcul.humalis:6)  12 ms en tout (18 %), 12 ms en propre, 1 appel
  fibonacci (calcul.humalis:1)     6,2 ms en tout (9 %), 6,2 ms en propre, 635 621 appels

Les lignes les plus coûteuses (sans les fonctions Humalis qu'elles appellent) :
  calcul.humalis:15  48 ms (69 %), 200 000 passages     ajouter "mot {i}" a mots
  calcul.humalis:8   8,8 ms (12 %), 3 000 000 passages  pour chaque i de 1 a n :
```

- « en tout » (in total) counts the time the function was running, its calls included; « en propre »
  (own), the time spent in its own lines.
- Calls and passes are exact: they come from Node's counter, not from the samples. Time is sampled every
  200 µs: on a very short program, it is approximate.
- The time of a computation Humalis does for a line (putting a number into a text, sorting a list) goes
  back to that line.
- « mémoire au plus haut » is the process memory at its peak.
- What follows `--` goes to the program, as with `humalis lancer`. Ctrl+C stops the program and still
  shows the profile (a TCP server that never ends, for example). The program runs a little slower while it
  is measured; its output shows as is, the profile comes after, on the error output.
### The same program in C

`--cible programme --natif` writes the program as readable C, then compiles it with the machine's C compiler
(`cc`, or the one in the `CC` variable):

```sh
humalis compile words.humalis --cible programme --natif --sortie words-c
./words-c/programme text.txt
```

The folder holds `programme.c` (one C function per Humalis function), the runtime (`humalis.h`,
`humalis.c`), a `Makefile` and a `LISEZMOI.md`. The program only depends on the C library. Its
output, its error messages (with their Humalis line) and its exit code are those of
`--cible programme`.

There is no garbage collector: each value counts who holds it and goes as soon as nobody does; a
list or a dictionary passed to a function is copied only if the function changes it; the
intermediate values of a line are freed all at once at its end. `make verifier` builds the program
with AddressSanitizer and UBSan, and `make deboguer` builds it for lldb or gdb (see “Debugging”). When a value's type is known (`nombre`, `booleen`, written or inferred from the
calls), the C writes it as a `double` or a `bool`, with no generic value: a function like `fib` computes as fast as
hand-written C (see `bancs/c`). A `nombre entier` is checked to have no decimal part, and computes like in
JavaScript (the same results beyond 2^53).

`--cible programme --wasm` builds `programme.wasm` with [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) (its
folder in the `WASI_SDK_PATH` variable, otherwise `/opt/wasi-sdk`), and `lancer.mjs`, which runs it
with Node, with no other tool:

```sh
humalis compile words.humalis --cible programme --wasm --sortie words-wasm
node words-wasm/lancer.mjs text.txt
```

A C program can also call a function from a C library. The `utiliser bibliotheque` block names the
library; each function in it gets a Humalis name, its values with their type, what it returns, and
its C name after `depuis`:

```humalis
utiliser bibliotheque "m" :
    fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"
    fonction angle avec y (nombre) et x (nombre) rend nombre depuis "atan2"

programme :
    afficher racine_cubique(27)
    afficher angle(1, 1)
```

The types: `nombre` (double), `nombre entier` (int), `texte` (const char *), `booleen` (bool);
without `rend`, the function returns nothing. The library is linked with `-l` followed by its name
(`-lm` here). These functions are available on the C and board targets. Other targets report the declaration line.
The board target links the named library through CMake.

Use `utiliser code c` to build a C source file together with the generated program or firmware.
Write the path relative to the Humalis file, using letters, digits, underscores, dots and hyphens
in the names. The build copies the source and its matching header if present.
The function signatures must agree with the C declarations. Measures cross the boundary as
`double` values in their base unit. This example returns a temperature in degrees Celsius.

```humalis
utiliser code c "./natif/mesure.c" :
    fonction mesure avec valeur (nombre entier) rend degres celsius depuis "mesurer"

programme :
    variable temperature = mesure(42)
    afficher "{temperature}"
```

```c natif/mesure.c
#include "mesure.h"

double mesurer(int valeur)
{
    return valeur + 0.5;
}
```

```c natif/mesure.h
#ifndef MESURE_H
#define MESURE_H

double mesurer(int valeur);

#endif
```

The C target translates calculations, texts, patterns (POSIX regular expressions), lists, records and types
with several forms, dictionaries and sets, matrices, lazy sequences (`produire`, `lignes du fichier`),
parallel computation (`en parallele` via `pthread`), functions passed as values, `essayer` and `refuser`,
dates, files, `noter`, `attendre`, `quitter`, tasks and channels. Requests, `en meme temps :`,
`lancer la commande` and CSV are not written there yet: the compiler says so, with the line, and writes
nothing.

In the C program, each task has its own thread, but only one runs at a time: it hands over when it
waits (a channel, another task, a duration), in the same order as `--cible programme`. WebAssembly
has no threads: `--wasm` refuses `lancer tache`, with the line (channels still work in the program
itself).

---

## 33. What each target can do

The same file produces every target. When a construct does not exist on a
target, the compiler says so clearly instead of producing something wrong.

| | web | web --statique | linux | apple | android | windows | godot | unreal |
|---|---|---|---|---|---|---|---|---|
| Pages, elements, styles, theme | yes | yes | yes | yes | yes | yes | games only: the scene's page, in the interface | games and 3D scenes: the scene's page and `par-dessus la scene` (UMG) |
| Your own CSS | yes | yes | yes | partly (single-class rules; the rest is listed); to the point in a `dessinee pour` page, `@media` and dark mode included | partly (single-class rules; the rest is listed) | partly (single-class rules; the rest is listed) | no | no |
| Requests to a server | yes | yes | yes | yes | yes | yes | no (multiplayer rooms: yes) | no (multiplayer rooms: yes) |
| `memorisee` | yes | yes | yes | yes | yes | yes | yes | yes (Unreal save game, `USaveGame`) |
| `memorisee en secret` | no | no | yes | yes (Keychain) | yes (Keystore) | yes (encrypted by Windows) | no | no |
| `essayer` | yes | no | yes | yes | yes | yes | yes | yes |
| Keyboard shortcuts | yes | yes | yes | yes | yes (keyboard attached) | yes | no | no |
| Hand-written native view | no | no | no | yes (Swift, `sur apple`) | yes (Kotlin, `sur android`) | yes (C#, `sur windows`) | in a 3D scene (GDScript or Godot scene, `sur godot`) | inside a 3D scene (C++, an `AActor`, `sur unreal`) |
| JavaScript modules (`utiliser module`) | yes | no | yes | no | no | no | no | no |
| The Humalis engine | yes | no | yes | no | no | no | no (Godot draws) | no (Unreal draws: Lumen, Nanite) |
| Charts, maps, audio, video, files | yes | yes | yes | yes | yes | yes | no | no |
| Data tables in a page (`tableau t par 50`) | yes (DuckDB-WASM, otherwise in memory) | no | yes (likewise) | yes (in memory, no Parquet or SQL) | yes (in memory, no Parquet or SQL) | yes (in memory, no Parquet or SQL) | no | no |
| Several languages | yes | yes | yes | yes | yes | yes | first language only | first language only |
| Photo, scanner, Face ID, vibration, signature, offline | yes (vibration: Android) | no | no | yes | yes | no | no | no |
| `en arriere plan` | no | no | no | yes | yes | yes (scheduled task) | no | no |
| Sitemap, share preview | yes | yes | no | no | no | no | no | no |
| Games: scene, `a chaque image`, keys, gamepad, sounds | yes | no | yes | yes | yes | yes | yes | 3D scenes (C++ module: `a chaque image`, keys, gamepads 1 to 4, placed sounds, sequences; 2D refused → Godot) |
| Games, level 2: camera, Tiled tiles, animation, particles, `deplacer`, `rebondir`, fingers, vibration | yes | no | yes | yes | yes | yes | yes (gamepad vibration) | no (2D refused → Godot) |
| Games, level 3: 3d (glTF models, camera, lights, materials, mouse, placed sound) | yes | no | yes | yes | yes | yes | yes | yes (glTF through Interchange + Nanite, full PBR, spotlight and area panel, sky and fog, realistic Lumen and LUT rendering, depth of field, indirect lighting, reflections, water, wind, terrain, `.hscene` sets, model animations, sequences filmed by `humalis filmer`) |
| Games, level 4: physics (Jolt: mass, bounce, gravity, vehicle, character, ray, camera that does not go through walls) | yes | no | yes | yes | yes | yes | yes | yes (Chaos: bodies, ChaosVehicles vehicles, characters, rays, camera that does not go through walls) |
| Graphics card | yes (WebGPU, else the processor) | no | yes (WebGPU, else the processor) | yes (Metal) | yes (OpenGL ES 3.1, else the processor) | yes (on the processor) | no | no |
| Computer vision (OpenCV 5.1.0) | yes (WebAssembly) | no | yes (WebAssembly) | yes (OpenCV framework) | yes (Android NDK SDK) | yes (prebuilt DLL) | no | no |

The server (`--cible serveur`) is generated separately, from the `serveur`
block. The `godot` target produces a game for Godot: see [part 42](#42-games-in-godot). The `unreal` target produces an Unreal Engine 5.9 project for a 3D scene: see [part 44](#44-3d-scenes-in-unreal-engine-5).

### The Android application

`--cible android` writes readable Kotlin: each page is a Compose function, its
variables are state, and its events are functions that wait for the server without
blocking the screen. Navigation goes through Navigation Compose, and Android's back
button returns to the previous page. The icons are the same as on the web.

```sh
humalis compile taches.humalis --cible android --sortie taches-android --serveur https://api.mysite.com
```

- `memorisee` values stay on the device; `memorisee en secret` and the session go
  through a vault encrypted by the Android Keystore.
- From the emulator, the computer is called `10.0.2.2`: a server started on
  `http://localhost:3000` is reached automatically. Otherwise only `https://` is allowed.
- The application tabs are a bar at the bottom of the screen. At the root of a tab, going back returns
  to the previous tab; from the first one, it leaves the application. On iPhone, in a drawn page,
  swiping from the left edge does the same.
- The icon comes from the site's `logo` (a PNG): a background that reaches the edge, and the drawing in
  the middle. Each phone cuts it to its own shape, and Android 13 can show it in the theme colours.
- The published application (`gradle bundleRelease`) keeps only the code and images it uses. Errors
  still give their Humalis line. `-Phumalis.alleger=non` keeps everything, to compare.

The whole language works on Android, as on Apple:

- **Languages and fonts**: the application starts in the device's language when the site
  has it; `selecteur de langue` and `changer langue par …` change it. Theme fonts shipped
  as `.ttf` or `.otf` are loaded.
- **Navigation**: sub-pages show inside their parent page, and a link to an anchor
  (`carte#desserts`) scrolls down to it. `liens profonds "magasin"` opens the application
  from `magasin://produit/42`; with `et domaine "…"`, `https://` links open it too: compile
  with `--empreinte` (the certificate's SHA-256 fingerprint, given by `keytool -list -v`)
  and publish the file written in `a-publier-sur-le-site/`.
- **Device**: `photo dans …`, `scanner code dans …`, `position dans …`, `verifier identite`
  (fingerprint, face or the device code), `vibrer` and `signature dans …`. Each permission
  is requested the first time it is needed.
- **Files**: `fichier "…" dans …` opens the system picker, `envoyer fichier …` follows its
  progress, `telecharger bon de …` and `telecharger … en csv` open or share the file.
- **Media**: charts keep the web's colors, scales and “Voir les données” table; maps show
  OpenStreetMap tiles and their attribution; audio and video go through Android's player and
  never start on their own.
- **Account**: invitations, account roles and fields, choosing a password from the link
  received, Google or Apple login, payment (the payment page opens in the browser),
  `demander a ia`, whose answer appears as it comes, and `activer notifications`, through
  Firebase Cloud Messaging (see “Notifications”).
- **Real time and offline**: `en direct`, `avec hors ligne`, `… hors ligne` sends (kept on
  the device, sent in order when the network returns) and `en arriere plan :` (run by the
  system about every quarter of an hour, when the network is there).
- **Motion and keyboard**: entrance animations and `effet leve` follow the device's
  “remove animations” setting. A list `avec deplacement` is reordered with a long press,
  then a drag; TalkBack offers “Move up” and “Move down” (named « Monter » and
  « Descendre »). With a keyboard attached, the page's shortcuts work.
  `menu de l'application` becomes the “⋮” menu at the top of the app, with its shortcuts.
- **Native components**: `actualiser en tirant` becomes pulling the page down,
  `action en glissant` slides the row to the left, `menu d'options` opens on a long press
  (TalkBack offers these actions too) and `etat vide` shows its icon in the middle.
- **App forms** (see “App-only forms”): the widget (Glance, refreshed by
  WorkManager and when leaving the app; in a drawn
  app it follows the project's CSS, light and dark), received shares, opened files, the icon's
  shortcuts, the Quick Settings tile, the keyboard, the live activity (an ongoing
  notification with its progress, promoted on Android 16) and notification buttons.
  `sur montre` pages form a Wear OS module (`montre/`) and `sur tele` pages an Android TV
  module (`tele/`), driven by touch or by the remote. Voice commands go through Google
  Assistant's App Actions, which take no reply to speak: the app opens, shows the
  sentence and reads it aloud. System search stores the records in AppSearch, which the
  launcher may or may not show. Android Auto shows the list; Google must approve the app
  before it is published.
- **Sources**: a source with a secret key goes through the server's gateway, with the
  session; the key never ships with the app.

CSS becomes Compose, rule by rule, when a rule targets a class (`.card { … }`): background,
color, text size and weight, margins and padding, border, corner radius, shadow, width, and
the gap between children. A `utiliser style "./android.css" sur android` stylesheet applies
to Android only.

### The Windows application

```sh
humalis compile boutique.humalis --cible windows --sortie boutique-windows --serveur https://api.mysite.com
cd boutique-windows
dotnet build
dotnet publish -c Release -r win-x64
```

The generated folder is a readable .NET 10 project in C# and WPF, not meant to be
edited by hand. `dotnet publish` gives a single `.exe` file that contains .NET (with its native
libraries next to it, if the program has any): nothing to install on the PC (`-r win-arm64` for an ARM PC). Building also works on a
Mac or on Linux; only running it needs Windows 10 or 11.

If the program optimizes, works with formulas, sees, transcribes or runs an AI on the device, it
needs an engine written in C or C++. There is nothing for you to build: no Visual Studio, no CMake.
At compile time, Humalis downloads the prebuilt library (DLL), and only the one your program needs:

| Your program | The library | Engine |
|---|---|---|
| `optimiser :`, `affecter` | `humalis-optim.dll` | HiGHS |
| `planifier tournees`, `planifier emploi du temps`, logical constraints (`tous differents`, `si … alors`) | `humalis-ortools.dll` | Google OR-Tools |
| `formule`, `derivee de`, `primitive de`… | `humalis-symbolique.dll` | SymEngine |
| `codes qr dans`, `objets dans`, `bords de`… | `humalis-vision.dll` | OpenCV |
| `ia … avec le modele "….gguf"` | `llama_humalis.dll` and its two variants | llama.cpp |
| `ia … avec le modele "….onnx"` | `onnx_humalis.dll` | ONNX Runtime |
| `transcrire` with a model | `whisper_humalis.dll` and its two variants | whisper.cpp |
| a `.ktx2` texture | `textures_humalis.dll` | Basis Universal |

- Every file is checked against its SHA-256 fingerprint, when it is downloaded and then at every
  compilation, and kept in the Humalis cache: the next time, no connection is needed. A wrong
  fingerprint or a missing connection stops the compilation with a clear sentence.
- The project gets the DLLs for x64 and ARM64, with their licences (`natif/dll`). `dotnet build` and
  `dotnet publish` put the ones of the architecture being built next to the `.exe`, and the `.msi`
  installer carries them: keep them next to the `.exe`, the only place where the application looks.
- They only need Windows 10 or 11: no “Visual C++ Redistributable” to install for the people who
  use your application.
- `HUMALIS_DLL_WINDOWS` changes where they come from: an `https://…` address or a folder of yours
  that holds the same files. `HUMALIS_HORS_LIGNE=1` forbids any download.
- To build them yourself, compile with `HUMALIS_DLL_WINDOWS=a-la-main`: the project's `LISEZMOI.md`
  says where the CMake of each one is and where to put the result.

- The look follows Windows 11 (Fluent theme), light or dark like the system;
  `changer theme par sombre` changes that choice, and it is kept.
- One page at a time, with a Back button, `Alt+←` and the mouse's back button.
- The Humalis server is called with the same session as the Apple application: the
  token is kept encrypted by Windows, readable only by the person signed in to the
  Windows session. `memorisee` goes to `%LOCALAPPDATA%`.
- Several languages: the selector, `changer langue`, and numbers, prices and dates
  written the way the chosen language writes them; the choice is kept on the PC.
- Charts, maps (OpenStreetMap tiles, or another provider with `tuiles`), audio and
  video with their transcript, QR codes, SVG images, choosing and uploading files,
  `sous page`, anchors and the application's tabs.
- `partager …` copies the text (and the link) to the clipboard.
- `en direct`: the list is read again when the server announces a change, as long as the
  page is open.
- Animations and hover effects are not drawn yet; the compiler says so.
- What Humalis cannot do yet is written in C#: `utiliser composant "Carte" sur windows
  "./natif/Carte.cs"`, with its NuGet libraries (`paquet windows "…" version "…"`); see
  "A hand-written native view".
- `payer total pour r` opens the payment page in the browser; back in the app,
  the page reads its data again, and the paid record shows up.
- AI and agents: `demander a ia` (plain, named, `comme <donnee>`, `avec l'image …`), `classer`,
  `les N plus proches`, `parler a agent` (streaming, WPF approval cards, resume after decision,
  pending reload), `ia … sur l'appareil` (llama.cpp `.gguf` and ONNX Runtime `.onnx` via P/Invoke,
  bounded SHA-256 download, server fallback), on-device agents, `transcrire` (local decoding
  and whisper.cpp via P/Invoke) and `lire a voix haute`.
- Not on Windows yet: signing in with Apple, invitations,
  notifications sent by the server. Compilation stops and says which line needs them.

The app-specific forms work with nothing to install: the app registers itself with Windows
at each launch, for the signed-in person, without administrator rights (installed by the Microsoft
Store, its package does it: see "Through the Microsoft Store"). It only runs once:
an opened file, a right-click or a notification button is passed to the window already open.

- `page "…" dans la barre du systeme`: an icon in the notification area. A click opens the
  page in a small window next to the icon; right-click offers Open and Quit. Closing the
  app's window hides it without stopping it. `et nombre reste` puts the value in a badge on the
  icon, and in its tooltip.
- `raccourcis de l'icone`: the jump list of the taskbar button.
- `quand on ouvre un fichier`: the app appears in "Open with" for these extensions.
  Windows 10 and 11 let the person choose the default app.
- `lancer au demarrage de l'ordinateur`: shown in Task Manager ("Startup apps");
  `avec discret`, only in the notification area.
- `quand l'utilisateur touche "…" dans une notification`: Windows notifications with their
  buttons; a button answers without opening the window.
- `menu clic droit`: the File Explorer right-click. On Windows 11 the command is under
  "Show more options" (or Shift+F10), as for any unpackaged app.
- `quand on partage vers l'application`: the Windows "Share" panel does not open the app
  yet. The app is in the right-click "Send to" menu:
  `partage.fichier` is the file path, `partage.texte` the text of a `.txt`, `partage.lien`
  the address of an Internet shortcut. The compiler reminds you.

Uninstalled from Windows Settings, the app removes what it registered by itself. Without an
installer, `Application.exe --desinstaller` does it: run it before deleting the `.exe` file.

Without code signing, Windows shows a warning (SmartScreen) on first launch: "More
info", then "Run anyway".

---

### The Humalis rendering engine

The website is produced by the Humalis engine: it is the default.

```sh
humalis compile site.humalis --cible web --sortie site
```

Each page is an HTML file already written by the compiler, which a small script
picks up without rebuilding it. When a variable changes, only what reads it
changes. `humalis developper` and `humalis tester` use it too. What the engine cannot
do yet is reported at compile time, with its line.

The desktop app also takes the engine's pages, one per address. A value
`memorisee en secret` is kept in the computer's vault by the engine.

A module (`utiliser module`) is loaded only by the pages that use it. It can mount
whatever it wants in the element it receives: a drawing, a library, a custom browser
element. Anything shown after
loading (data from the server, a component) is not in the initial HTML.

A click made before the page is ready is not lost: it is replayed as soon as the
page is ready.

`pour chaque t dans taches avec animation :` makes rows slide when the list
changes, and new rows fade in (unless the person asked for less motion). It works
on the web: elsewhere the compiler says so and rows change without
sliding.

#### Real time

`en direct` keeps a page up to date when the server changes:

```humalis
page "commandes" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes en direct
```

An order created elsewhere appears by itself, without a reload. The server only
announces that something changed: the page then re-reads the normal route, with its
access rules, so nothing private travels through this channel. It works on the web,
on the desktop, on Apple, on Android and on
Windows. After a connection loss, the page reconnects by itself and catches up with what
changed. Static pages read the list once, and the compiler says so.

With a PostgreSQL database you can run several copies of the server: a change received
by one is announced by all. Without PostgreSQL, keep a single copy. Changes close
together are grouped, and pages do not all re-read at the same moment.

#### Reading the server at build time

To have public pages carry their content in the HTML, give your server's address
in `humalis.projet.json`:

```json
{ "principal": "site.humalis", "moteur": "humalis", "lireServeur": "https://api.example.com" }
```

Nothing is read unless you ask. Four rules always apply:

- only `tout le monde peut lire` routes are read, never a restricted page;
- the read is anonymous: no key, no cookie;
- whatever comes from the server is written as text, never as code;
- the address uses https, and a redirect is not followed.

For a `source`, name each public route: `"lireSources": ["api/products"]`.
A source that sends a key is never read.

Data removed from the server stays in the HTML until the next build: rebuild the
site after an important deletion.

## 34. Capture application errors

Place this form at the top of the file. Its body receives the error:

| Value | What it holds |
|---|---|
| `erreur.message` | the message |
| `erreur.type` | the error name (`TypeError`…), or `Erreur` when unknown |
| `erreur.ligne` | the Humalis line (`boutique.humalis:12`) |
| `erreur.pile` | the stack, as text |
| `erreur.appels` | the stack as a list, most recent call first: `fichier`, `fonction`, `ligne`, and `du_projet` (true for your own code); empty when the stack cannot be read |
| `erreur.page` | the page or route |
| `erreur.version` | the application version |
| `erreur.date` | when the error happened, not when it was sent |
| `erreur.plateforme` | `web`, `ios`, `android`, `bureau`, or `serveur` |

```humalis
quand une erreur arrive :
    envoyer requete vers "https://erreurs.exemple.fr/v1/envoi" avec message = erreur.message et pile = erreur.pile
```

The capture uses each target's native error hooks. Fatal Android errors and Apple `NSException`s are saved and sent on the next launch, with their date and stack; a native Apple fatal signal (`SIGTRAP`, `SIGABRT`…) records the signal number, timestamp, and last known Humalis line (without the full native call stack). The same form can appear inside `serveur "api" :`. HTTPS requests time out after three seconds; sending failures are swallowed, and the same error is limited to three reports per minute. Passwords, secrets, tokens (`Bearer`, JWT, cookies), credentials in URLs, URL parameters, and form contents are not sent; the name of the home folder (`/Users/…`, `/home/…`, `C:\Users\…`) is masked.

### A system that requires a key

Most error-tracking systems require a key. It is read from the server's `.env`, like a source's key; the address can be read there too:

```humalis
quand une erreur arrive :
    jeton secret depuis l'environnement "ERREURS_CLE"
    envoyer requete vers l'environnement "ERREURS_ADRESSE" avec message = erreur.message et pile = erreur.pile

serveur "api" :
    quand une erreur arrive :
        jeton secret depuis l'environnement "ERREURS_CLE"
        envoyer requete vers l'environnement "ERREURS_ADRESSE" avec message = erreur.message et pile = erreur.pile
```

- The key goes in the `Authorization` header (`Bearer …`). `dans l'entete "X-Cle"` puts it in another header, `dans le parametre "key"` in the address. It applies to every request of the block.
- Switching systems means changing the `.env`, with no recompiling. Without an address, without a key, or with an address that is not HTTPS, nothing is sent, and the server says so at startup.
- Pages and applications never hold the key: they send their report to their server (`POST /humalis/erreurs`), which adds the key and makes the written request itself. It receives only the error fields, never an address or a header, so it relays nothing else. A report weighs at most 16 KB; one address sends at most 30 per minute.
- In a project split into services, the accounts service receives these reports.
- Without a server in the project, a secret key or a `.env` address is rejected at compile time.
- `jeton public "…"` still works for a key meant to be seen: it is sent by the application itself.

Both variables go in the server's `.env` (`.env.exemple` lists them).

### Speaking your tracking system's format

Each system expects its own report shape. Prepare the pieces with `calcul`, then send them: a value can be a record (`fiche avec …`), a list (`[…]`), a number, `vrai` or `faux`, `identifiant unique` (a unique id), or `maintenant` (now). `transformer … avec …` rewrites each call of the stack.

```humalis
quand une erreur arrive :
    jeton secret depuis l'environnement "ERREURS_CLE" dans l'entete "X-Cle"
    calcul pile = transformer erreur.appels avec (appel donne (fiche avec fichier appel.fichier et fonction appel.fonction et ligne appel.ligne et app appel.du_projet))
    calcul exception = fiche avec type erreur.type et message erreur.message et pile pile
    calcul evenement = fiche avec id identifiant unique et date erreur.date et niveau "erreur" et exception exception
    envoyer requete vers l'environnement "ERREURS_ADRESSE" avec version = 1 et plateforme = erreur.plateforme et evenements = [evenement]

serveur "api" :
    donnee note :
        titre : texte
    route "notes" :
        tout le monde peut lire note
```

`inverse de …` reverses a list, for a system that wants the oldest call first:

```humalis
quand une erreur arrive :
    calcul cadres = inverse de (transformer erreur.appels avec (appel donne (fiche avec filename appel.fichier et function appel.fonction et lineno appel.ligne et in_app appel.du_projet)))
    calcul exception = fiche avec type erreur.type et value erreur.message et stacktrace (fiche avec frames cadres)
    envoyer requete vers "https://erreurs.exemple.fr/v1/envoi" avec timestamp = erreur.date et level = "error" et release = erreur.version et exception = (fiche avec values [exception])
```

- A value that is sent comes only from the error, from what you write, from `identifiant unique`, or from `maintenant`. A page variable, a field, a source, or the signed-in person is rejected as early as `verifier`, even when hidden in a `calcul` or deep inside a record. A name such as `mot_de_passe`, `secret`, or `jeton` is rejected at every level.
- A `calcul` reads the ones written before it. `identifiant unique` is drawn once per error there.
- With a secret key, the application still sends only the error fields: the server builds the report. It checks every field, keeps at most one hundred calls, and accepts neither a future date nor one older than thirty days.
- The same block can be written inside `serveur "api" :` (a server additionally allows direct interpolation `"{erreur.message}"` and the field names `authorization` and `contenu`). A package (`utiliser paquet`) cannot declare `quand une erreur arrive` or a `serveur` block, and only one `quand une erreur arrive` is allowed per project. Reserved internal server variables (`DATABASE_URL`, `JWT_SECRET`, etc.) are rejected.
- On the relay (`POST /humalis/erreurs`), the rate limiter runs before reading the body, groups IPv6 addresses by `/64`, rejects `Sec-Fetch-Site: cross-site` requests and unauthorized origins when `CORS_ORIGINS` is set, deduplicates the same error (3 per minute), enforces a global cap (120 per minute), and caps the outgoing body at 256 KB. A `transformer` cannot be nested inside another `transformer`.

### Processing before routes (`avant chaque requete`)

Inside a server, `avant chaque requete :` (or `avant chaque requete vers "commandes" :` for a single route) runs **after** Astratra security (security headers, CORS, rate limiting, etc.) and **before** the server routes. It reads `requete.entete "…"`, `requete.adresse`, and `requete.methode`, can log metrics, or reject the request with an HTTP status between 400 and 599 (`refuser avec 426 "Mettez l'application à jour"`).

```humalis
serveur "boutique" :
    avant chaque requete :
        si requete.entete "x-version" est "1" :
            refuser avec 426 "Mettez l'application à jour"
```

### Persistent queue (`en file d'attente`)

Inside a server event (`quand commande est creee :`, an action, or a scheduled task), `en file d'attente avec N essais :` stores the job in the database (surviving restarts and running only once across multiple server instances). On failure, it retries up to `N` times with exponential backoff; a final failure is written to the log.

```humalis
serveur "boutique" :
    emails
    donnee commande :
        email : texte
    route "commandes" :
        tout le monde peut creer commande
        quand commande est creee :
            en file d'attente avec 3 essais :
                envoyer email a commande.email avec sujet "Reçu" et texte "Merci"
```

### Uniqueness and indexes (`unique`, `index sur`)

Inside a server `donnee`, `unique` at the end of a field guarantees no duplicate can be created or updated (the database creates a unique index and any duplicate, even concurrent, is rejected with HTTP status `409`). `index sur a et b` creates a single or composite index on the named fields.

```humalis
serveur "boutique" :
    donnee commande :
        statut : texte
        cree_le : date
        email : texte unique
        index sur statut et cree_le
```

### Encrypting a field in the database (`en secret`)

Add `en secret` at the end of a field (`numero : texte en secret`) to automatically encrypt it at rest via Astratra's vault (`ENCRYPTION_KEY`) and decrypt it on read. The compiler refuses searching, filtering, sorting, uniqueness, or indexing on an `en secret` field.

```humalis
serveur "boutique" :
    donnee client :
        nom : texte
        numero : texte en secret
```

### `.env` settings for production and development

- `HUMALIS_BASE_CONNEXIONS=20`: sets the connection pool size for PostgreSQL, MySQL, or MariaDB.
- `DATABASE_URL_LECTURE=…`: routes reads to a read replica, while routing anyone who just wrote back to the primary database.

## 35. Recording and cropping media

Inside an event, declare a file variable with `rien`, then use `enregistrer audio dans note`, `enregistrer video dans clip`, `scanner document dans invoice`, or `recadrer photo`. These are French language keywords. The result is a file, like `photo dans photo`, which can be displayed or sent to a server. Canceling keeps the previous value. Recording and cropping are available on the web, desktop, Apple, Android, and Windows targets. Document scanning exists on Apple and Android; other targets reject it at compile time.

```humalis
page "memo" :
    titre "Memo"
    variable note = rien
    variable clip = rien
    variable invoice = rien
    variable photo = rien
    bouton "Audio"
    quand l'utilisateur clique sur "Audio" :
        enregistrer audio dans note
    bouton "Video"
    quand l'utilisateur clique sur "Video" :
        enregistrer video dans clip
    bouton "Document"
    quand l'utilisateur clique sur "Document" :
        scanner document dans invoice
    bouton "Crop"
    quand l'utilisateur clique sur "Crop" :
        recadrer photo
```

Each recording opens a screen with the duration, Start, Stop, playback, Start over, Confirm, and Cancel. By target:

- **Apple**: sound is an `.m4a` file and video a `.mov` in H.264. The microphone and camera are declared in the project only when used. `scanner document` uses the iPhone and iPad scanner; a Mac has none, so the person picks images or a PDF.
- **Android**: sound is an `.m4a` and video an `.mp4` (CameraX). `scanner document` uses Google's scanner, which needs up-to-date Google Play services; without them, the person reads a clear message.
- **Windows**: sound is an `.m4a` and video an `.mp4`, with no MSIX package. If the microphone or camera is denied to desktop apps in Settings, Privacy, the person reads a clear message.

A scanned document is always a PDF; `facture.apercu` shows an image of its first page.

### Recording the voice without a window

For a "mic" button next to a field, a whole screen is too much. Write **`sans fenetre`**: the page's own button is
enough.

```humalis
page "message" :
    titre "Message"
    variable note = rien
    bouton "Parler"
    si un enregistrement est en cours :
        texte "Je t'écoute…"
    quand l'utilisateur clique sur "Parler" :
        si un enregistrement est en cours :
            arreter l'enregistrement
        sinon :
            changer note par rien
            enregistrer audio dans note sans fenetre
            si note n'est pas rien :
                afficher "Message enregistré."
```

- The rest of the event waits for the end: the next line has the file. It is sent like a chosen file
  (`envoyer fichier note vers …`).
- `arreter l'enregistrement` ends it and hands over the file; `si un enregistrement est en cours :` (or `n'est pas en cours`)
  changes the page meanwhile. One recording at a time, ten minutes at most.
- `annuler l'enregistrement` (cancel the recording) throws it all away: the variable does not change, nothing is kept or sent.
- `onde du micro` (wave of the mic) draws the voice during the recording or the dictation, with the time passing. Otherwise
  it takes no room. It is drawn on every target.
- Mic refused, or nothing recorded: the variable does not change, and the person reads why if the mic is refused.
  Leaving the page throws the recording away and turns the mic off.
- The mic only opens on a gesture from the person: never when the page opens, nor from a timer.
- **Targets**: web, desktop, Apple (iPhone, iPad, Mac), Android and Windows, with the same rules. The file is an `.m4a`
  on the last three. On a phone, an incoming call or the app going to the background ends the recording, and the file is
  handed over. Games refuse the sentence, with its line.

```humalis
page "message" :
    titre "Message"
    variable note = rien
    bouton "Speak"
    quand l'utilisateur clique sur "Speak" :
        enregistrer audio dans note sans fenetre
    si un enregistrement est en cours :
        onde du micro
        bouton "Discard"
        quand l'utilisateur clique sur "Discard" :
            annuler l'enregistrement
```

### Dictating into a field

A "mic" button writes what the person says, **as they speak**. Write **`dicter dans champ "…"`**.

```humalis
page "message" :
    titre "Message"
    champ texte long "Message"
    si la dictee est possible :
        bouton "Micro"
    si une dictee est en cours :
        texte "Je t'écoute…"
    quand l'utilisateur clique sur "Micro" :
        si une dictee est en cours :
            arreter la dictee
        sinon :
            dicter dans champ "Message"
```

- **`dicter dans brouillon`** writes into a variable. `dicter en anglais dans champ "Message"` picks the language; without it, it is the
  application's language, or the one the person chose when there are several.
- The text is added at the end of what is written. The person can correct or empty the field meanwhile: their words stay, and the rest
  is added after them.
- `arreter la dictee` ends it. So do 30 seconds of silence, ten minutes, leaving the page, hiding the tab or, on a phone, the app going
  to the background. What is written stays. The next line runs at the end.
- `si la dictee est possible :` shows the button only where it works. A refused mic or a missing language is shown to the person, and
  goes to `si erreur :` inside an `essayer` block.
- The mic only opens on a gesture, and does one thing at a time: recording a sound ends the dictation.

**Where the voice goes.** It stays **on the device**. Add **`sinon en ligne`** to accept an outside service when the device cannot do it
alone: `dicter dans champ "Message" sinon en ligne`. The compiler then reminds you to say so in your privacy page.

| | On the device | With `sinon en ligne` |
| --- | --- | --- |
| iPhone, iPad, Mac | the system's recognition; from version 26, the language installs on first use | Apple's service, on an older device |
| Android | the phone's recognition, if it has it (Android 12 and later) | the phone's service, often Google's |
| Web | recent Chrome, Edge and Firefox, on a computer | the browser's service, also in Safari and in Chrome on a phone |
| Windows | no: the sentence needs `sinon en ligne` | Microsoft's service; the person turns on "Online speech recognition" in Settings |

The Linux desktop application, the static site, command-line programs and games refuse the sentence, with its line.

## 36. Debugging

### An error shows its Humalis line

When an error happens while the application runs, it names the line of your file, not a line of the generated code:

```
Erreur, ligne 12 de boutique.humalis : Cannot read properties of null (reading 'prix')
```

This holds on every target: the browser console (site and desktop), the server terminal, Logcat on Android, the Visual Studio Output window on Windows, crash reports and the debugger on Apple. Inside `quand une erreur arrive`, `erreur.ligne` gives that line (`boutique.humalis:12`) and `erreur.pile` names the Humalis lines it went through.

### Logging a value

`noter` writes values to the development console, with the line that logs them:

```humalis
page "panier" :
    variable panier = ["Livre", "Stylo"]
    variable total = 42.5
    bouton "Payer"
    quand l'utilisateur clique sur "Payer" :
        noter panier et total
        noter "Après paiement" et total * 2
```

The console shows `[boutique.humalis:6] panier = ["Livre", "Stylo"] ; total = 42,5`. A quoted text is written as is. `noter` goes inside an event, a function, a `programme :`, or a server action.

In production, `noter` writes nothing: the built site no longer contains the call, neither does a Release app, and the server and the program stay silent when `NODE_ENV` is `production`. During development, notes go to the browser console, the server terminal, the program's error output, the Xcode console, Logcat (tag `Humalis`), or the Visual Studio Output window.

### The log

`journal` writes an operations event, **in production too**: what you read later to understand what happened. Four levels, from finest to most serious:

```humalis
programme :
    journal a partir de information
    variable stock = 3
    variable jeton_api = "tok-123"
    journal detail "Réglages lus"
    journal "Commande validée" avec stock
    journal avertissement "Stock bas" avec stock et jeton_api
    journal erreur "Paiement refusé"
```

- `journal "…"` writes an information event; `avertissement` (warning), `erreur` (error) and `detail` come right after the word. Values come after `avec`, each with its name, as with `noter`.
- Each line carries the time, the level, the message, the values and the Humalis line: `2026-12-01T22:14:03.120Z AVERTISSEMENT Stock bas ; stock = 3 ; jeton_api = «masqué» [caisse.humalis:7]`.
- The log shows `«masqué»` for names that mean a password, token, key or secret (`mot_de_passe`, `jeton_api`, `cle`…), including fields inside records and lists of records on every target.
- Program and server: information and detail go to standard output, warning and error to the error output.

The threshold and the format are set in the `programme :` block, or right under `serveur … :`:

```humalis
serveur "boutique" :
    journal a partir de avertissement
    journal en json
    donnee commande :
        total : nombre
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
        seul admin peut faire "valider" sur commande :
            journal "Commande validée" avec commande.total
```

- Without a setting, the log writes from `information` up in production (`NODE_ENV=production`), and everything during development.
- The `HUMALIS_JOURNAL` variable (`detail`, `information`, `avertissement`, `erreur`) wins over the threshold written in the file: you can see a server's details without redeploying it.
- `journal en json` writes one JSON line per event (`moment`, `niveau`, `message`, `ligne`, then the values), for a log collector. The server adds `requete`, the current request number; its readable line goes through `createLogger` from `@astratra/core`.

In apps, `journal` goes inside an event or a function, like `noter`: the browser console (information and up in the built site), Console.app on Apple (subsystem: the app identifier), Logcat on Android (tag `Humalis`), and on Windows the Output window plus one file per day in `%LOCALAPPDATA%\<app>\journal` (the last seven days kept). On a board, it goes through the ESP-IDF log.

### The API documentation

`humalis compile … --cible serveur` always writes `openapi.json` (OpenAPI 3.1) next to the server: each route, what it reads and writes, each action (`peut faire "…"`), each payment and summary, `/sante` and the login. Fields come from the data (types, bounds, fields the server decides), and each operation says who may call it, from the written rules. `#` comments placed right above a `route`, a `donnee` or an action become their description, including in files loaded with `utiliser fichier`:

```humalis
serveur "boutique" :
    documentation de l'api
    # Un article du catalogue.
    donnee article :
        nom : texte
        prix : nombre entre 0 et 1000
    # Le catalogue : tout le monde le lit, seul un admin le change.
    route "articles" :
        tout le monde peut lire article
        seul admin peut modifier article
```

- The generated server and `humalis lancer` serve the document (`GET /openapi.json`) and its page (`/documentation`) when you use `documentation de l'api`. The page uses no scripts or outside services.
- `documentation de l'api pour admin` keeps them for admins.
- In a project made of services, each documented service has its own addresses: `/documentation/catalogue` and `/openapi/catalogue.json` (the service name, lowercase without accents: `serveur "Catalogue été"` gives `catalogue-ete`), and `/documentation` becomes a home page listing the documented services. The same addresses work under `humalis lancer` and behind the `entree` relay; each service keeps its own rights (`pour admin`). Any other address under `/documentation/` or `/openapi/` answers 404.
- Without the sentence, nothing is served: the file stays in the output folder, for whoever writes another app.

`humalis documenter` does the same for a file or a package: each `fonction` and each `type` that is not `interne`, with its parameters, types, contracts (`exige que …`, `entre … et …`), its `#` comments and the `test`s that call it, shown as examples.

```bash
humalis documenter paquets/dates-fr
humalis documenter paquets/dates-fr --sortie docs
humalis documenter outils.humalis --json
```

Without `--sortie`, the Markdown page is printed in the terminal; `--json` gives the same for another tool.

### The inspector

With `humalis developper`, a round button at the bottom right of the page opens the inspector (or Alt + Shift + I). It shows live:

- the page variables and their values;
- the requests to the server, with what was sent and the response;
- denied permissions (401 and 403 responses) and their message;
- notes and errors.

Each line it mentions opens in VS Code. The inspector exists only in development: it never goes into a built site.

### The debugger in VS Code

The Humalis extension for VS Code sets breakpoints in your `.humalis` files. Open the file, click in the gutter to set a breakpoint, then press F5 (or "Humalis: Debug this file"). The program stops on the line; you step from one Humalis line to the next and read the variables.

In `.vscode/launch.json`, `cible` picks what is debugged:

```json
{
  "type": "humalis",
  "request": "launch",
  "name": "The server",
  "cible": "serveur",
  "programme": "${workspaceFolder}/boutique.humalis"
}
```

- `"web"`: the site, served by `humalis developper` and opened in Chrome (`"navigateur": "edge"` for Edge);
- `"serveur"`: the server, run in Node;
- `"apple"`: the Mac app, built by Xcode and run by lldb (with `"equipe"` for signing).

Variables carry their Humalis names: on the server, an action’s record is called `commande`, as in your file.

Android and Windows are not debugged in VS Code: Windows is debugged in Visual Studio, Android in Android Studio.

### The Visual Studio debugger (Windows)

Open the project generated by `humalis compile --cible windows` in Visual Studio 2026 (the project targets .NET 10). Set the breakpoint in your `.humalis` file, then start with F5. The program stops on your line. F10 moves to the next Humalis line, F11 steps into a function on its first line, and the generated C# never shows. A page variable shows its value, with the type "variable Humalis".

### The debugger in Android Studio

With the Humalis extension for JetBrains IDEs, Android Studio stops inside your `.humalis` files:

1. `humalis compile boutique.humalis --cible android --sortie android` generates the project;
2. open the `android` folder in Android Studio, then your `boutique.humalis` file (File › Open);
3. click in the gutter of an event line to set a breakpoint, then run "Debug 'app'" on the emulator or on the phone.

The app stops on the line. "Step Over" (F8) moves from one Humalis line to the next, "Step Into" (F7) enters a Humalis function called by the line, and a step after the last line of an event lets the app run until the next breakpoint: stepping never shows the generated Kotlin code. The Variables view shows the variables under their name (`compte = 3.0`, `panier`, `message = "Bonjour"`, the parameters of a function) and the call stack names the Humalis lines it went through ("quandCliqueAjouter — ligne 20 de boutique.humalis"). Breakpoint conditions work as usual.

Lines that produce code (the body of events, functions, timers) take a breakpoint; an empty line or a comment does not. The project's "debug" build writes a "Humalis" stratum (JSR-45) into every class, from the `app/humalis-lignes.txt` table: that is what Android Studio reads. It sits next to Kotlin's own stratum without changing it: a breakpoint set in the generated Kotlin code, even inside an `inline` function, stops as usual, together with those of the `.humalis` file. A Release build carries none.

### The C program in lldb or gdb

The C generated by `--cible programme --natif` points back to your file: each line that comes from a Humalis line carries a `#line` directive, and the rest of the generated code is hidden from the debugger. `make deboguer` builds `programme-debogue`, without optimisation and with debug information:

```sh
humalis compile calcul.humalis --cible programme --natif --sortie calcul-c
cd calcul-c && make deboguer
lldb ./programme-debogue
```

In lldb, `b calcul.humalis:7` sets the breakpoint and `run` starts the program. `next` moves to the next Humalis line, `step` enters a Humalis function on its first line, and `frame variable` shows the variables under their names (`prix`, `total`, a function's parameters). gdb reads the same information (`break calcul.humalis:7`, `next`, `step`, `info locals`). Numbers and booleans read directly; a list or a text is a runtime value (`HValeur`). A board's firmware does not have these directives yet.

---

## 37. Going to production

`npm start` is enough to try things out. To open your app to real people, you need a server that
restarts on its own, a backed-up database, HTTPS, and a way to update without losing anything. The
produced server brings what is needed; this chapter says how to use it.

### Before opening

What the server answers at each address (sign-in, data, sync, errors) is described in
[the protocol of the produced server](protocole.md) (in French), for anyone who wants to plug another client into it.

- The database is set: `DATABASE_URL` (PostgreSQL, MySQL, MariaDB or a document database) or `HUMALIS_BASE` (SQLite). Without a database, data stays in memory and is lost on stop. SQLite suits a single server; for several instances, one of the others. With SQLite, the backup is a copy of the file (`sauvegardes/….sqlite`).
- `JWT_SECRET` is at least 32 random characters, and is in no repository.
- By default the firewall refuses a sent text that contains a script tag, `javascript:`, `${…}`, `../../../` or `eval(`; the refusal names the field. For a programming course, a technical forum or a support desk where people paste code, set `HUMALIS_PARE_FEU=adresses`: these texts are stored, SQL injections and trapped addresses are still refused.
- `HUMALIS_ADRESSE_SITE` is the site's public address, in `https://`.
- `npm test` passes: the rule, session and attack tests (`tests/attaques.test.ts`) are written for your program.
- The server sits behind a relay doing HTTPS, with `HUMALIS_RELAIS=1` and `HUMALIS_ECOUTE=127.0.0.1`. It then keeps its connections open longer than nginx or Caddy do (130 seconds): without `HUMALIS_RELAIS`, a submission may now and then get a 502 error.
- A backup runs every night, and you have tried a restore at least once.

### The server: a service, a relay, HTTPS

The produced server's `deploiement/` folder gives examples to adapt. Nothing reads them: copy the
ones you need.

- `<name>.service`: the server as a systemd service, restarted if it falls.
- `Caddyfile`: a Caddy relay in front of the server, which requests the HTTPS certificate itself.
- `Dockerfile`: an image, if you prefer a container.

`GET /sante` answers 200 when the server and its database answer, 503 otherwise. Give this address
to the relay or the orchestrator: it will send nothing to a server that is starting or stopping.

On stop (`SIGTERM` from a deployment, or Ctrl+C), the server accepts no new request, finishes the
ones in progress, then closes its database. `HUMALIS_ARRET_SECONDES` bounds that wait (10 by
default): an `en direct` listener is closed when the delay ends, and the page reconnects on its own.

If the database restarts, the server does not fall: during the cut `/sante` answers 503 and
requests answer 500, then everything resumes without intervention.

### Backing up

```sh
npm run sauvegarde                          # sauvegardes/2026-11-12-03-15-00.jsonl.gz
npm run sauvegarde -- /elsewhere/copy.gz    # where you choose
```

All tables are read at the same instant, with the server running. The file holds the accounts and
their hashed passwords: copy it off the server, encrypted. `deploiement/` gives the systemd service
and timer for a nightly backup that keeps the last fourteen.

For a very large database, your database's own backup tool remains the reference; both are equivalent
as long as the database fits in a few gigabytes.

### Restoring

```sh
npm run restauration -- sauvegardes/2026-11-12-03-15-00.jsonl.gz
npm run restauration -- sauvegardes/2026-11-12-03-15-00.jsonl.gz --remplacer
```

Stop the server first. On a fresh database, the tables are created from the backup: nothing to
prepare. The restore refuses a table that already holds rows; `--remplacer` empties them first. It is all or
nothing: a cut file, a missing table or a refused row, and nothing is changed. A line longer than
64 MB stops the reading (`HUMALIS_SAUVEGARDE_LIGNE_MAX`, in bytes, for another cap); on a document
database, only the indexes the server creates itself are taken back. The backup takes every table of
the database: give the server a database of its own.

### A project in services

`humalis compile … --cible serveur` writes one folder per service and the `entree` relay. In order:

1. In the accounts service, `npm run cles` writes the token key: private (for it) and public (for the
   others). Then, in each service, `npm run cle-service` writes the pair it signs its calls and messages
   with: its private key (`HUMALIS_SERVICE_CLE_PRIVEE`) stays in its `.env`, its public key goes into the
   `.env` of each of the others (`HUMALIS_SERVICE_CATALOGUE_CLE=…`). A missing public key is reported at
   startup: that service's messages are then refused. To change a key without downtime, see “Changing a key”.
2. In each service: `cp .env.exemple .env`, then its database, its keys, the token key, the address of the services it calls or notifies
   (`HUMALIS_SERVICE_CATALOGUE=http://127.0.0.1:3002`…) and `HUMALIS_RELAIS=1`. Each service has its own
   database, backups, `/sante` and clean stop; it is deployed and updated on its own.
3. The `entree` relay (`cd entree && cp .env.exemple .env && npm start`) gives a single public address:
   it sends `/api/produits` to the catalogue, `/auth` to the accounts service, and so on. Pages, the web
   and the apps (`--serveur`) talk only to it: one address, one cookie, no CORS. You can use the relay
   of your choice: the path table is in `entree/LISEZMOI.md`. Its `/sante` answers 200 when every
   service answers ready.
   It does not do HTTPS: put the relay that does (Caddy, nginx) in front of it, and then set
   `HUMALIS_RELAIS=1` and `HUMALIS_ECOUTE=127.0.0.1` in `entree/.env` too. It finds the visitor's
   address in what that relay wrote and gives it alone to the services, whose limits then count
   each visitor.

A message that could not leave waits in the outbox and leaves again (2 s, 4 s, 8 s… up to an hour):
it is never lost. After seven days of failures, each new failure is an error in the log. In
development, `humalis developper` targets the relay (port 8080, or `HUMALIS_SERVEUR`).

### Changing the program without losing data

Records are kept as they were written. When the data changes in the program:

- **a field added** with `au depart`: old records receive that value on start; without `au depart`,
  they do not have the field;
- **a field renamed**: write `telephone : texte (avant "tel")`, and records keep their value;
- **a field removed**: it stays in the database, but the server no longer returns it: a read only
  gives the fields of today's data;
- **a type that changes**, or a stricter limit: old values are not converted; only later creations
  and changes are checked.

To know where the stored records stand, after `npm run build`:

```sh
npm run verification
```

```
« produit » : 3 fiches, aucune ne suit la donnée.
  - « prix » hors de ses limites (doit être entre 0 et 100) : 1 fiche
  - « stock » sans valeur : 3 fiches
  - « coutAchat » retiré du programme, encore dans la base : 3 fiches
```

Nothing is changed: the script reads, all tables at the same instant, whether the server runs or
not. `-- --detail` adds the identifiers of the records. It returns 1 when a value no longer has the
right type or is outside its limits: a deployment script can stop there. Run it before starting the
new server, then after: a renamed field is announced as taken over at the next start.

`npm run verification -- --nettoyer` erases from the database the fields removed from the program,
in a single transaction. There is no way back: take a backup first. A renamed field is never erased.

Take a backup before deploying a program that changes its data.

### Updating

Recompile with the new Humalis version into the same folder (your `.env`, your `node_modules` and
your backups are kept), then:

```sh
npm install && npm test && npm run build
```

and restart the service. `humalis packs --verifier <folder>` says whether the project's security
packs are behind. With two instances behind the relay, update them one after the other: `/sante`
takes the restarting one out of the relay.

### Several instances

With PostgreSQL, sessions, closed tokens, sends already done and scheduled tasks are in the
database: several instances of the same server can run behind a relay. Two things are counted per
instance: rate limits, and the attachment volume per hour.

### Monitoring

- The server log (the service output) reports each 500 error with its request number, and its
  Humalis line when it comes from your program.
- Humalis imposes no monitoring system: `quand une erreur arrive`, in the server and at the top of the file for
  pages, sends each error to the system of your choice (chapter 34). Its address and key go in the server's `.env`.
- `GET /sante` is enough for an outside probe.

### Secrets

- Changing `JWT_SECRET` signs everyone out: each person signs in again, nothing is lost.
- `ENCRYPTION_KEY` encrypts the key vault and the six-digit code secrets: losing it makes them
  unreadable. Keep it out of the database; to change it, see "Changing a key" just below.
- Service settings (AI, e-mails, payments, meetings) are changed in the `.env`, then a restart.

### Changing a key

Every signature between services states its version, its algorithms and its keys (their identifiers, the `kid`s,
which `npm run cle-service` prints). It is **hybrid**: each service has two keys, ES256 and ML-DSA-65
(post-quantum), and each call carries both signatures, both required. What is accepted comes from the `.env`, never from the request received. A key
can therefore be changed without taking the project down:

- **A service's key** (`HUMALIS_SERVICE_CLE_PRIVEE`):
  1. in that service, `npm run cle-service` writes its two new keys (ES256 and ML-DSA-65);
  2. in each of the other services, put the new public keys **in front of** the old ones, separated by commas
     (`HUMALIS_SERVICE_CATALOGUE_CLE=<new>,<old>`), then restart them: they accept both;
  3. in that service, replace `HUMALIS_SERVICE_CLE_PRIVEE` with the new private keys and restart it: it signs with
     them;
  4. once everything runs, remove the old public keys from the other services.
- **A leaked key**: add its identifier to `HUMALIS_SECURITE_CLES_REVOQUEES` (several, separated by commas) in each
  service. It is refused at once, even while still configured; then change it as above. A service whose own key is
  revoked refuses to start.
- **Never the same key for two uses**: the access-token key (`HUMALIS_COMPTES_CLE_…`) is not a service's key. A
  service that finds them equal refuses to start.
- **The access-token key** (`npm run cles` in the accounts service): when you change it, also put the new public
  key in the other services. Tokens already handed out are no longer accepted: each person signs in again,
  nothing is lost. With `@astratra/security` 1.16.0, this key becomes composite (ML-DSA-65-ES256, post-quantum and
  classical, as a JWK): such a token is about 5 kB and stays **on the server**; the browser and the apps only keep a
  64-character session id, and the other services read the session at the accounts service. To change keys without
  downtime: put the new public key in front of the old one in `HUMALIS_COMPTES_CLE_PUBLIQUE` (everywhere, accounts
  service included), then the new private key in the accounts service; an old ES256 key is still read while listed.
  A key vault filled by an older version is still read until `HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA`.
- **The policy** (`HUMALIS_SECURITE_POLITIQUE`): empty, it is the one chosen at compilation. A new project is
  `hybride`: both signatures are required, and a service without its ML-DSA-65 key refuses to start.
- **Updating a project already deployed** (produced before hybrid signatures): at the next compilation, its
  services move to `transition` on their own, until a date (90 days later, written in `.humalis-projet` and kept
  by later compilations; `HUMALIS_SECURITE_TRANSITION_JUSQUA` changes it). Meanwhile each service still reads the
  old format and the classical envelope (ES256 only) of a service **whose ML-DSA key it does not have yet**, never
  of a service that is already hybrid; and it also signs in those formats, for the services not yet updated. Give
  each service its two keys (`npm run cle-service`): as soon as all keys are double, the transition behaves as
  hybrid (the log says so); then write `HUMALIS_SECURITE_POLITIQUE=hybride`. After the date, the old format and the
  classical envelope are refused anyway.
- **Node 24.8 or later** for a project with services (ML-DSA-65 in `node:crypto`). The hybrid envelope is about
  5 kB in an HTTP header: a proxy in front of the services must accept 8 kB header lines (the default of nginx
  and Node).
- **`ENCRYPTION_KEY`** (the key vault and the six-digit code) changes without downtime:
  1. put the new key (`openssl rand -base64 32`) in `ENCRYPTION_KEY` and the old one in
     `HUMALIS_COFFRE_ANCIENNES_CLES` (several, separated by commas), then restart: everything is still read, and
     what is written takes the new key;
  2. at startup, the server rewrites with the new key every vault value and every six-digit code secret that an
     old key had encrypted; a value no key can read is never overwritten;
  3. when the log says nothing depends on the old keys any more, remove `HUMALIS_COFFRE_ANCIENNES_CLES`. Recovery
     codes given before the change only work while it is there: after that, each person makes new ones from their
     account (their six-digit code is enough).

  With several instances of the server, first give each one the new key in `HUMALIS_COFFRE_ANCIENNES_CLES` (it reads
  it without using it yet), then swap the two keys everywhere; the old one is removed when the log of a start made
  after the swap says so. **A leaked key**: its id (the log prints it when the vault opens) in
  `HUMALIS_COFFRE_CLES_REVOQUEES`; it is refused at once, even while still listed, and what it encrypted is no longer
  read: give those values to the vault again, and the six-digit code of the accounts concerned must be set up again.
  One key encrypts at most four billion values (the vault is far from it).
- **Data encrypted on the device** (web, Apple, Android) keeps its key on the device: nothing to change by hand.
  Each content starts with a version byte, protected with it; contents written by an older version are still
  read. With a random nonce, one key holds at least four billion encrypted contents: a database on a device comes
  nowhere near.

### Post-quantum

A large enough quantum computer would break today's public-key signatures and key exchanges (ECDSA, RSA,
X25519). It breaks neither symmetric encryption nor hashes of a good size. Someone can already record what goes by
to read it later, and a public key burnt into a board lives ten years. So Humalis follows two rules, with no new
sentence in the language: everything goes through the keys and the `.env`.

- **Hybrid**: wherever a public key is shared, every signature is double, classical (ECDSA P-256) and
  post-quantum (ML-DSA-65, FIPS 204). It is accepted only if both hold: if one falls some day, the other still
  protects.
- **Agility**: every signature, token and piece of encrypted data says its format, its algorithms and its key (its
  `kid`). Changing an algorithm or a key becomes a setting, without breaking what runs.

| What is protected | How | Against a quantum computer |
|---|---|---|
| A board's firmware update | HMUP file: ECDSA P-256 and ML-DSA-65, version number (anti-rollback) | **hybrid** |
| The access tokens of a project in services | ML-DSA-65-ES256 composite (the revision of the IETF draft is written in the token), kept on the server; the browser and the apps only hold a 64-character session id | **hybrid** |
| The signature between the services of a project | an ES256 and ML-DSA-65 envelope, both signatures required | **hybrid** |
| The HTTPS key exchange when Node does the TLS | X25519MLKEM768, negotiated by default by Node 24 | **hybrid** |
| The passkey of the desktop app on a Mac (macOS 26 or later) | a P-256 key and an ML-DSA-65 key, both in the Secure Enclave; the server requires both signatures (`@astratra/security` 1.17.0) | **hybrid** |
| The tokens of a single server and of rooms | HS256: a secret key the server shares with no one | symmetric, already safe |
| Encrypted fields, the key vault, data on the device, two-factor authentication | AES-256-GCM | symmetric, already safe |
| Passwords | scrypt | already safe |

256-bit keys keep a 128-bit margin even against a quantum computer: that is why the single server and rooms stay
on HS256 (a token of about 300 bytes, instead of 5 kB).

What is not in Humalis's hands follows each party's announcements: Apple's and Google's notifications, web
notifications, the passkeys of browsers, phones and Windows Hello, the desktop key of a Mac before macOS 26 (the system has no
ML-DSA there: P-256 only) and the ESP32-S3's
Secure Boot v2 (RSA-3072). A board's HTTPS goes through ESP-IDF's mbedTLS (4.1.1 in ESP-IDF 6.1.1), which has no
post-quantum key exchange yet: its key exchange stays on X25519 or P-256, but an update is still protected by its two
signatures. The HTTPS of the apps (browsers, Electron, Apple, Android, Windows) is that of each system.

**The policies** (`HUMALIS_SECURITE_POLITIQUE`, in each service's `.env`; empty means the one chosen at compile
time):

- `hybride`, the one of a new project: both signatures are required everywhere; a service without its ML-DSA-65
  key refuses to start. An envelope whose ML-DSA signature was removed is refused, even if it looks like an old
  classical envelope: what is accepted comes from the `.env`, never from what arrives.
- `transition`, the one of a project produced before hybrid signatures, for 90 days: each service writes hybrid
  (and, for those not yet updated, the old format) and still reads the classical envelope of a service **whose
  ML-DSA key it does not have yet**, never of a service already hybrid. As soon as every key is double, it behaves
  as hybrid.
- `classique`: ES256 only, for a service that cannot do otherwise yet. Avoid it.

**The end date**: a transition always has one (`HUMALIS_SECURITE_TRANSITION_JUSQUA`, for example `2027-03-01`,
written in `.humalis-projet` at compile time). Without a date, the service refuses to start; after it, the old
format and the classical envelope are refused.

**Rotation and revocation**: each key has its id (`npm run cle-service` and `npm run cles` print it). Several public
keys separated by commas are accepted together, for the time of a rotation; `HUMALIS_SECURITE_CLES_REVOQUEES`
refuses a leaked key at once, even while still configured. `ENCRYPTION_KEY` has the same moves:
`HUMALIS_COFFRE_ANCIENNES_CLES` for the time of a rotation, `HUMALIS_COFFRE_CLES_REVOQUEES` for a leaked key. The
steps are in "Changing a key", above. For a board,
see "A connected board": `humalis signer cles` creates both pairs, and boards already shipped get one last classical
update (`--classique`) **while the classical signature is still safe**; set yourself a date to send it.

**HTTPS**: Node 24 (OpenSSL 3.5) negotiates X25519MLKEM768 as soon as the browser offers it, and falls back to
X25519 with an older browser; HTTPS calls from one service to another offer it too. But **behind a proxy** (Caddy,
nginx, a host, a content delivery network), the proxy does the TLS: it is the one that must negotiate
X25519MLKEM768. nginx linked to OpenSSL 3.5 or later and Caddy from 2.10 do it by default; for a host, read its
documentation. To check, with OpenSSL 3.5 or later:

```sh
openssl s_client -connect example.com:443 -brief < /dev/null
# Negotiated TLS1.3 group: X25519MLKEM768
```

**What travels**: a hybrid envelope between services is about 5 kB in a header (a proxy in front of the services
must accept 8 kB per header line); the header that sets the session cookie of a project in services is 135 bytes,
because the composite token (5 kB) stays on the server.

**What to watch**: the token composite follows an IETF draft whose revision is written in every token (the final
version will be added without breaking tokens); the versions of Node and of the security packs (`humalis packs
--verifier <folder>` says whether a project is behind).

### The site and the apps

- The site (`--cible web`, with or without `--statique`) is dropped on a file host. Its `_headers` file carries the
  content policy: Cloudflare Pages and Netlify read it on their own; elsewhere, copy its lines into
  the response headers.
- Apple, Android and Windows apps go through their stores: see `docs/publier-sur-les-stores.md`.
- The desktop app (Electron) updates itself from the address of the `site` block or of
  `mises a jour depuis "…"`: put what `npm run paquet` prepares in its `mises-a-jour/` folder. On a
  Mac, the application must be signed.

### What Humalis does not do for you

Renting the machine, opening the domain, watching disk space, keeping backups elsewhere, and
checking from time to time that they can be read back.

---

## 38. A board's firmware

Humalis also writes the firmware of an electronic board: the ESP32-S3 and the ESP32 to begin with. The
file names its pins, declares its real-time tasks, its interrupts and its timers, then says what the board
does at start-up. `--cible carte` turns it into an ESP-IDF project; `humalis lancer` runs it on a simulated
board, with no hardware.

```humalis
branchements :
    voyant sur la broche 2 en sortie
    bouton sur la broche 0 en entree, tiree vers le haut
    ventilateur sur la broche 6 en modulation a 25 kilohertz, entre 0 et 90 %
    sonde sur la broche 1 en analogique

chien de garde 2 secondes

variable seuil_atteint = faux
variable appuis = canal
variable mesures = liste de nombres de 60 au plus

tache mesure toutes les 100 millisecondes, priorite haute, au plus 5 millisecondes :
    variable v = tension de sonde
    si v est plus grand que 1,5 volts :
        changer seuil_atteint par vrai
        regler ventilateur a 80 %
    sinon :
        changer seuil_atteint par faux
        regler ventilateur a 20 %
    si elle depasse :
        noter "mesure en retard"

tache boutons :
    pour chaque n dans appuis :
        afficher "appui sur le bouton"

tache journal toutes les 1 minute, priorite basse, memoire 16 kilooctets :
    si nombre de mesures est egal a 60 :
        retirer element 1 de mesures de mesures
    variable volts = arrondi de (tension de sonde / 1 volt) a 2 chiffres
    ajouter volts a mesures
    afficher "{nombre de mesures} mesures"

quand bouton descend :
    envoyer 1 dans appuis

toutes les 500 millisecondes :
    basculer voyant

micrologiciel pour "esp32-s3" :
    allumer voyant
    afficher "démarrage"
```

### Pins

`branchements :` names each pin once: its name, `sur la broche` (on pin) and its number (GPIO), then its mode.

| Mode | Used with |
|---|---|
| `en sortie` (output) | `allumer voyant`, `eteindre voyant`, `basculer voyant` (on, off, toggle); `voyant est haut` |
| `en entree` (input; `, tiree vers le haut` or `vers le bas`: pull-up, pull-down) | `bouton est appuye` (pressed), `est haut`, `est bas`; `quand bouton descend :` |
| `en modulation a 25 kilohertz` (PWM; `, entre 0 et 90 %`) | `regler ventilateur a 60 %` (set the duty cycle) |
| `en analogique` (analog) | `tension de sonde`: a measure in volts |

The compiler checks that the pin exists on the board (and is not used by the flash memory), that it is
wired only once, that an analog pin is on ADC1 (ADC2 is kept by Wi-Fi), and that each sentence fits the
mode. With a pull-up, an input is "pressed" when it is low. A duty cycle written outside a PWM pin's bounds
is refused; a computed one is brought back within the bounds and the log says so. Pins are named at the
top of the file, before the tasks and functions that use them.

### Tasks

`tache nom :` is a FreeRTOS task, with its settings separated by commas:

- `toutes les 10 millisecondes` (every 10 ms): the period; the task wakes at the planned time, with no
  drift. Without a period it runs once (and may wait on a channel, like `boutons`);
- `priorite haute`, `normale` (the default) or `basse`: high, normal or low priority;
- `au plus 2 millisecondes` (at most): the deadline of one round; `si elle depasse :` (if it overruns),
  inside the task, runs when a round took longer, otherwise the log notes it;
- `memoire 16 kilooctets`: its memory zone (8 KB by default);
- `sur le coeur 1`: the core it runs on.

An error that nothing catches is written to the log with its line, and the task starts again at its next
round. `attendre`, channels, `essayer` and `refuser` work in a task. `lancer tache` is not allowed: a task's
memory is reserved at start-up, so a task is declared at the top of the file.

`chien de garde 2 secondes` (watchdog) restarts the board when a task round lasts longer.

### Interrupts and timers

`quand bouton monte :`, `descend :` or `change :` (rises, falls, changes) listens to an input;
`toutes les 500 millisecondes :`, at the top of the file, is a timer. Their block must finish quickly and
never wait: the compiler only allows numbers, booleans, pins and `envoyer … dans` a board channel there; a
text, a list, `attendre` or a function that uses them is refused, with the line. The rest goes through a
channel to a task. On the board, the interrupt only drops its number into a queue: a priority-20 task runs
the block.

### Memory, without a garbage collector

The variables at the top of the file are the board's, shared by the tasks: a number (with or without a
unit), a boolean, a channel of numbers or booleans, or a bounded list (`liste de nombres de 60 au plus`,
a list of at most 60 numbers). They are read and changed without races between the two cores. A bounded
list refuses one element more than its bound; in a task, `ajouter` only goes to a bounded list, so memory
never grows without end.

Each task has its own memory zone, reserved at start-up, and nothing goes through `malloc` afterwards. The
zone is emptied at the end of each round; when full, it stops the round (the log says so) and the task
starts again at its next round. The compiler counts each task's memory (zone and stack) and refuses what
exceeds the board; `--cible carte` prints this count.

### Trying it on the simulated board

```sh
humalis lancer serre.humalis --scenario serre-scenario.txt
```

The simulated board runs the same C on this machine, with a virtual clock: only waits move time forward.
The scenario gives the inputs, at their time:

```
0 ms : sonde a 1,65 volts
120 ms : bouton descend
130 ms : bouton monte
fin a 3 secondes
```

Each log line carries its time: `[120 ms] appui sur le bouton`, `[250 ms] voyant : bas`.

### The ESP-IDF project

```sh
humalis compile serre.humalis --cible carte --sortie serre-esp32
cd serre-esp32 && idf.py set-target esp32s3 && idf.py build && idf.py flash monitor
```

The folder holds `main/programme.c` (one C function per task, interrupt and start-up), the runtime
(`humalis.c`, `humalis.h`, `humalis-carte.h`), `main/carte-esp32.c` (FreeRTOS, GPIO, LEDC, ADC, timers,
watchdog) and `sdkconfig.defaults`. When `idf.py` is on the PATH, the command also builds the firmware;
otherwise it says how. `--simulee` writes the simulated board instead (`make`, then
`./micrologiciel scenario.txt`). The complete example is `exemples/regulateur-de-serre.humalis`.

### Adding an ESP-IDF component

`paquet carte` adds a registry component to `main/idf_component.yml`. The three numbers pin the
version: pick one your ESP-IDF accepts (the registry says so; `led_strip` 3.1.1 needs ESP-IDF 5.2 or
later). To call a C function from the component, use `utiliser bibliotheque` with its short name,
or use `utiliser code c` to wrap a function that takes a C structure. The simulator does not install
the registry component.

```humalis
paquet carte "espressif/led_strip" version "3.1.1"

micrologiciel pour "esp32-s3" :
    afficher "Le projet inclut le composant du ruban de voyants."
```

## 39. Buses and drivers

A sensor, a display or a GPS talks over an i2c bus, an spi bus or a serial link. The wiring declares the bus,
then each device on it and the driver that knows how to talk to it. A driver has its fields and functions;
inside them, `lire` (read) and `ecrire` (write) address its device.

```humalis
branchements :
    voyant sur la broche 2 en sortie
    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz
    thermo sur le bus capteurs en tmp102

pilote tmp102 sur i2c a l'adresse 0x48 :
    lectures : nombre

    # Deux octets, poids fort d'abord : la température en 256es de degré.
    fonction temperature rend degres celsius :
        lire 2 octets au registre 0x00 dans brut
        changer lectures par lectures + 1
        rendre entier de brut 1 a 2, poids fort d'abord, signe / 256 * 1 degres celsius

tache mesure toutes les 1 seconde :
    variable t = arrondi de (thermo.temperature() / 1 degres celsius) a 2 chiffres
    afficher "{t} °C"

micrologiciel pour "esp32-s3" :
    allumer voyant
```

- **Buses**: `bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz`;
  `bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz`;
  `liaison serie gps : emission 17, reception 18, a 9600 bauds`. The compiler checks the pins, the
  frequencies and how many buses the board has.
- **Devices**: `thermo sur le bus capteurs en tmp102` takes the driver's address;
  `en tmp102 a l'adresse 0x49` changes it. Two devices on one i2c bus never share an address; a serial link
  or an spi bus carries a single device.
- **Reading and writing**: `lire 6 octets au registre 0xF7 dans brut`, `ecrire [0xF4, 0x27]` (i2c);
  `echanger [0x9F, 0, 0] avec ecran dans retour` (spi); `lire 32 octets dans trame` and
  `lire une ligne dans phrase` (serial). Outside a driver, name the bus:
  `lire 2 octets de capteurs a 0x50 dans brut`.
- **Bytes**: `0x76` and `0b1010` are written as is; `et binaire`, `ou binaire`, `ou exclusif`, `non binaire`,
  `decale de 4 a droite` (or `a gauche`) and `bit 3 de x` work on unsigned 32 bits, on every target.
  `entier de brut 1 a 2, poids fort d'abord, signe` assembles bytes; `(octets)` is their type, the same as for
  a binary file (`octets de`, `lire les octets du fichier`): a frame read on a bus or a written list `[0x42, 0x4D]`
  goes in as is.
- **Units in types**: `rend degres celsius`, `(metres par seconde)`.
- **One device, one task**: two tasks run at the same time; a device used by both would mix their exchanges.
  One task owns it and passes its readings to the others.

Drivers live in packages. The official package `utiliser paquet "@humalis/pilotes" version "1.0"` brings
`bme280` (temperature, humidity, pressure, with the datasheet's compensation) and `pms5003` (fine particles);
only the drivers that are wired go into the firmware. On the simulated board, the scenario fills the registers
and the serial link:

```
0 ms : capteurs a 0x48, registre 0x00 = [0x19, 0x40]
500 ms : gps recoit "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"
1000 ms : air recoit [0x42, 0x4D, 0x00, 0x1C]
fin a 3 secondes
```

The log shows every write: `[3 ms] capteurs → 0x76 : F4 27`. The ESP-IDF project uses `i2c_master`,
`spi_master` and `uart`.

## 40. A connected board

A board joins Wi-Fi, talks to an MQTT broker, shows itself to a phone over Bluetooth, keeps its settings in
flash, sleeps, and updates itself remotely with a signed firmware.

```humalis
branchements :
    voyant sur la broche 2 en sortie
    bouton sur la broche 0 en entree, tiree vers le haut

variable reseau = "" avec memorisee en secret
variable cle_reseau = "" avec memorisee en secret
variable intervalle = 60 avec memorisee
variable temperature = 21,5
variable reveils = 0 gardee pendant le sommeil

messagerie "mqtts://messages.exemple:8883" :
    quand un message arrive sur "station/commandes" :
        si message est egal a "dors" :
            dormir 10 minutes

bluetooth "Station" :
    service "181A" :
        caracteristique temperature "2A6E" en lecture et en notification
        caracteristique intervalle "2A21" en lecture et en ecriture
        caracteristique reseau "FF01" en ecriture
        caracteristique cle_reseau "FF02" en ecriture

quand le wifi se coupe :
    eteindre voyant

quand le wifi revient :
    allumer voyant

sommeil leger autorise

tache mesure toutes les 1 minute :
    publier temperature sur "station/temperature"
    notifier temperature

tache mise_a_jour toutes les 6 heures, priorite basse, memoire 16 kilooctets :
    essayer :
        mettre a jour depuis "https://maj.exemple/station.signe.bin" signee par "-----BEGIN PUBLIC KEY----- MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE… -----END PUBLIC KEY----- -----BEGIN PUBLIC KEY----- MIIHsjALBglghkgBZQMEAxIDggehAA… -----END PUBLIC KEY-----"
    si erreur :
        afficher "Mise à jour refusée : {raison}"

micrologiciel pour "esp32-s3" :
    changer reveils par reveils + 1
    essayer :
        se connecter au wifi reseau avec cle_reseau
        valider la mise a jour
    si erreur :
        afficher "Wi-Fi : {raison} ; réglez le réseau par Bluetooth."
```

- **Wi-Fi**: `se connecter au wifi reseau avec cle_reseau` waits at most ten seconds, then raises an error
  that `essayer` catches. The board reconnects by itself afterwards; `quand le wifi se coupe :` and
  `quand le wifi revient :` run on every change.
- **Flash memory**: `avec memorisee` keeps a board variable when power goes off (a number, a boolean or a
  text); `en secret` for a password. Every change is written.
- **Messaging**: `messagerie "mqtts://…" :`, then one `quand un message arrive sur "sujet" :` per subscribed
  topic; `message` is the text received. `publier temperature sur "station/temperature"` sends a text, a
  number (with a dot: `21.5`) or a boolean.
- **Bluetooth**: `bluetooth "Station" :`, its services and their characteristics. Each one shows a board
  variable, `en lecture` (read), `en ecriture` (write) or `en notification`; `notifier temperature` tells the
  listening phone. Known identifiers (2A6E temperature, 2A6F humidity, 2A6D pressure, 2A19 battery) are
  encoded as the standard says; a phone sets the network by writing `reseau` and `cle_reseau`.
- **Sleep**: `dormir 10 minutes` or `dormir jusqu'a ce que bouton descende` puts the board in deep sleep; it
  restarts on wake-up, with its stored variables and those `gardee pendant le sommeil` (a number or a
  boolean). `sommeil leger autorise` lets it doze between two rounds of its tasks.
- **Updates**: `mettre a jour depuis "https://…" signee par "…"` downloads the next firmware, checks both
  its signatures before installing it, installs it and restarts. The new version calls
  `valider la mise a jour` once it has proved itself; otherwise the board goes back to the previous one.

```sh
humalis signer cles cles-station
humalis compile station.humalis --cible carte --sortie station-esp32 --version 2
humalis signer station-esp32/build/station.bin --cle cles-station --version 2
```

The first command creates both key pairs, ECDSA P-256 and ML-DSA-65 (post-quantum). The text of
`cle-publique.pem` (both public keys, shortened in the example) goes into `signee par`; the private keys stay
out of the repository. The last one writes `station.signe.bin`, to put on the server: it carries both signatures,
and the board installs only if **both** hold. `--version` is an integer that rises with each version, the same
when compiling and when signing: the board refuses a number lower than its own (an old version served again)
and does not reinstall the same one, right from the factory. A higher number is kept only once the new version
has validated itself.

A board shipped before this format knows only the old one (ECDSA alone). It moves to hybrid through one last
classic update: `humalis signer cles` completes its folder without touching the ECDSA key, then
`humalis signer … --classique` signs, the old way, the firmware that knows both keys. From then on the board
refuses the old format. Do it while the classic signature is still safe. The generated project's LISEZMOI also
explains what Secure Boot, flash encryption and eFuse anti-rollback add (all irreversible).

On the simulated board, the scenario drives the server (a signed file on this machine: ECDSA checked with
`openssl`, ML-DSA-65 as on the board), the network and the phone:

```
0 ms : serveur "https://maj.exemple/station.signe.bin" sert "station.signe.bin"
3 secondes : bluetooth ecrit reseau = "Atelier"
12 secondes : messagerie station/commandes recoit "dors"
24 secondes : wifi se coupe
27 secondes : wifi revient
fin a 36 secondes
```

The ESP-IDF project uses NimBLE, Espressif's MQTT client (downloaded from its registry on the first build),
PSA for ECDSA, mldsa-native for ML-DSA-65 and a 4 MB partition table (two slots when the board updates itself). An `en secret`
variable is encrypted in flash when flash encryption is enabled. The complete example is
`exemples/station-de-mesure.humalis`: a BME280, a PMS5003, set-up over Bluetooth, publishing at the
interval received, updating on request.

## 41. Robots: ROS 2

Humalis writes ROS 2 nodes: what a node receives, what it publishes, its services and parameters, with units in the
messages; and a supervision that has the last word.

```humalis
noeud "base_mobile" :
    parametre vitesse_max = 0,5 metres par seconde
    variable odometrie (Odometry)
    variable batterie (BatteryState)

    recevoir commande (Twist) sur "/cmd_vel" :
        variable v = commande.lineaire.x
        si v est superieur a vitesse_max :
            changer v par vitesse_max
        changer odometrie.vitesse.lineaire.x par v
        changer odometrie.vitesse.angulaire.z par commande.angulaire.z

    recevoir mesure (BatteryState) sur "/batterie" :
        changer batterie par mesure

    publier odometrie sur "/odom" toutes les 100 millisecondes

    service "arret_urgence" :
        passer en etat "urgence"
        rendre "arrêt demandé"

superviser base_mobile :
    si aucune commande depuis 500 millisecondes :
        changer odometrie.vitesse.lineaire.x par 0 metres par seconde
        arreter les moteurs
    si batterie.tension est inferieure a 10,5 volts et etat est egal a "normal" :
        passer en etat "batterie faible"
```

- **Messages**: `Twist` (`lineaire`, `angulaire`), `Odometry` (`position`, `cap`, `vitesse`), `Imu`
  (`acceleration`, `rotation`, `roulis`, `tangage`, `cap`), `BatteryState` (`tension`, `courant`, `charge`),
  `LaserScan` (`angle_min`, `angle_max`, `pas`, `distances`). Every field has its unit: degrees in a radian field
  are converted, metres per second in a radians-per-second field are refused.
- **Receiving**: `recevoir commande (Twist) sur "/cmd_vel" :`; `commande.lineaire.x` is read in the block.
  `changer batterie par mesure` copies a whole message.
- **Publishing**: `publier odometrie sur "/odom" toutes les 100 millisecondes`, or `publier odometrie sur "/odom"`
  once, inside a block.
- **Parameters**: `parametre vitesse_max = 0,5 metres par seconde` is read like a variable and set from outside
  (`ros2 param set /base_mobile vitesse_max 0.2`).
- **Services**: `service "arret_urgence" :` (the standard Trigger service); `rendre "…"` gives the answer; a block
  that fails answers "failure" with the reason.
- **Supervision**: `superviser base_mobile :` is checked every 10 milliseconds, before any task.
  `aucune commande depuis 500 millisecondes` is true when the last message received is older (or none ever came).
  `passer en etat "…"` changes the robot's state, published on `/diagnostics`; `etat` reads it.
  `arreter les moteurs` sets every PWM output to 0 %; until the robot is back to the "normal" state, `regler` on
  them is ignored. The "urgence" state also zeroes every published `Twist`, on entry and on each publication (other
  states let it through).

### Declaring a message

Each field has a type. Use a unit, `nombre`, `texte`, `booleen`, a list of numbers, text or booleans,
or another named message. `depuis` on a field gives its ROS name. Measurements are exchanged
in Humalis base units, so `20 millimetres` crosses the interface as 0.02 metres. The compiler
generates `.msg` files and interface packages for the declared project messages. If the CLI finds
an interface in the active ROS environment (`AMENT_PREFIX_PATH`), the project depends on its package.

The built-in types also include `Point`, `Vector3`, `Quaternion`, `Pose`, `PoseStamped`, `Image`,
`CameraInfo`, `PointCloud2`, `JointState`, `Range`, and `Temperature`. The C runtime uses bounded
storage for message lists and text. Text fields hold up to 128 UTF-8 bytes and project message
lists up to 128 numbers or booleans, or 32 strings. On ESP32, use standard messages supported by the installed micro-ROS
library. The generated ESP-IDF project refuses project-specific messages. Lists of nested
messages and the field descriptors of a `PointCloud2` are unavailable.

```humalis
message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :
    ouverture : millimetres depuis "opening"
    force : newtons
    tenue : booleen depuis "holding"

noeud "pince" :
    variable etat_pince (EtatPince)

    recevoir mesure (EtatPince) sur "/mesure" :
        changer etat_pince par mesure
        publier etat_pince sur "/pince"
```

**Where it runs.** A file of nodes without `micrologiciel pour` targets a Linux computer (a Raspberry Pi, a PC)
with ROS 2 Jazzy:

```sh
humalis compile robot.humalis --cible ros2 --sortie robot-ros2
docker run --rm -it --network host robot
```

The command writes a colcon package (C on rclc, `package.xml`, Dockerfile) and builds it in Docker when Docker
answers. With pins (`branchements :` and `micrologiciel pour "esp32-s3"`), the nodes run on the simulated board; on
the ESP32 itself through micro-ROS: the board talks to a micro-ROS agent over its UART0 serial link (`--cible carte`;
the generated `LISEZMOI.md` says how to start the agent). The simulated board plays messages, services and
parameters:

```
0 ms : /batterie recoit tension 12
50 ms : /cmd_vel recoit lineaire.x 0,3, angulaire.z 0,1
120 ms : /scan recoit angle_min -1,5708, angle_max 1,5708, pas 0,3927, distances [3; 2; 0,4]
250 ms : appel arret_urgence
300 ms : parametre vitesse_max a 0,2
fin a 1 seconde
```

The log shows every publication (`[100 ms] /odom : vitesse.lineaire.x 0,3`), every state and every answer. The
complete example is `exemples/robotique/`: the mobile base (ESP32-S3: motors, encoders, wheel control at 100 Hz, odometry,
bumper, battery) and the brain (Raspberry Pi: it reads the laser and decides the command). The brain's whole
decision lives in functions with written units (`avancer`, `tourner`, `meilleure_direction`); it computes its position
from the base's speed and its IMU heading. A model can one day replace the rules there, without changing the node or
the supervision.

### The robot in a simulated world

Before building the robot, you try it in a physical world: its motors push real wheels, its encoders count wheel
turns, its laser sees the walls, it falls if it rolls off the floor. The simulator is
[MuJoCo](https://github.com/google-deepmind/mujoco) 4.1.0 (Apache 2 licence): `humalis lancer` downloads it once from
its official release (the `@mujoco/mujoco` package, in WebAssembly; with `--voir`, the C library), checks its SHA-256
fingerprint and keeps it in the Humalis cache; the compiler does not depend on it.
The program does not change: only the launch does.

The robot is described next to its firmware, one line per part, motor, encoder and sensor. Units are required and
every part gives its mass; the first part is the robot's body, which faces +x (its left is +y):

```humalis
robot "base" :
    chassis : boite de 30 par 14 par 8 centimetres, 2 kilogrammes
    roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a -4, 8, -2 centimetres
    roue droite : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a -4, -8, -2 centimetres
    roulette : sphere de 1 centimetre de rayon, 10 grammes, a 12, 0, -4,5 centimetres
    moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche
    moteur droit : fait tourner roue droite, 0,3 newtons metres au plus, commande par moteur_droit et sens_droit
    codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche
    codeur droit : sur roue droite, 20 fentes par tour, vers codeur_droit
    laser : sur le chassis a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "/scan"
    contact : a l'avant du chassis, vers pare_chocs
```

- **Parts**: `boite de … par … par …` (box), `cylindre de … de rayon et … de large` (cylinder), `sphere de … de
  rayon`, or `modele "roue.obj"` (OBJ or STL), then the mass (`2 kilogrammes`, `60 grammes`) and the place from the
  body's centre (`a -4, 8, -2 centimetres`). A part turned by a motor or counted by an encoder is a wheel (it turns
  about the left-right axis); a free sphere is a caster; other parts are fixed to the body. Wheels slightly behind
  the centre let the caster carry part of the weight: the robot does not rear up when its motors pull.
- **Links to the program**: `commande par moteur_gauche et sens_gauche` names a PWM pin (the duty cycle becomes a
  torque, up to the written torque) and the direction output (high: reverse); `vers codeur_gauche` sends one pulse
  per slot to the input; `vers pare_chocs` pulls the input low on contact. The compiler checks each pin's name and
  mode. A robot without a board, driven only by nodes, has a differential base: `commande par "/cmd_vel"` on the
  motors of its two wheels (two cylinders of the same radius, one on the left, one on the right); each command
  (`Twist`: `lineaire.x`, `angulaire.z`) gives each wheel's speed, which its motor follows; the last command stays.
- **Sensors**: `laser` (`LaserScan`, ten scans per second; a ray without echo reads 0), `centrale inertielle`
  (`Imu`), `distance` (`Range`), `articulations` (`JointState`), `contact`, and `camera` (`Image`, see
  "The simulated camera" below). The message type is checked against the node that receives the topic.
- **The motor** is a DC motor: the written torque is the stall torque; it drops with speed and reaches zero at the
  no-load speed (300 revolutions per minute).
- **Escape hatch**: `robot "bras" depuis "bras.urdf"` (or MJCF `.xml`) loads a robot described elsewhere; below it,
  the `moteur`, `codeur` and sensor lines name its joints and links.

The world reuses the shapes of 3D scenes: a floor, cubes and spheres, fixed, or free when they have a mass; a named
shape is used by tests and by the contact log:

```humalis
monde "salle" :
    sol de 8 par 6 metres avec frottement 0,9
    cube "mur" a 0, -0,4, 0,25 de 0,1 par 2,4 par 0,5 metres avec couleur gris
    cube "caisse" a 2, 1,6, 0,1 de 0,2 par 0,2 par 0,2 metres avec couleur rouge et masse 0,5
    lumiere du soleil venant de 1, -2, -1
    robot "base" a -2,5, 0, 0 metres regardant vers 1, 0, 0
```

The floor is a slab of the written size (beyond it, the robot falls). The unit at the end of a line applies to its
place and size; a robot is placed by its lowest point. `monde "entrepot" depuis "entrepot.sdf"` (or MJCF `.xml`)
loads a world described elsewhere. Imported files are read without DOCTYPE or entities, by relative paths, next to
the program.

```sh
humalis lancer base-mobile.humalis --monde salle.humalis
humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis --voir
humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis --pendant 40 secondes --vitesse max
```

Each program runs with its real C, on its simulated board, step by step with the world (1 ms): duty cycles go to the
motors, encoders, contacts and sensors come back to the inputs and to the topics. The programs' topics are linked
together, without installing ROS. `--pendant` gives the simulated duration (10 seconds by default); `--vitesse 4`
runs four times faster than real time, `--vitesse max` as fast as possible; `--voir` opens the world's window on the
Mac (the camera follows the robot; closing the window ends the simulation); a `--scenario` adds events (a voltage, a
press). The log keeps the simulated board's format:

```
[0 ms] monde : base : x -2,5 m, y 0 m, cap 0°
[100 ms] monde : /scan : distance devant 2,33 m
[200 ms] cerveau : /cmd_vel : lineaire.x 0,3999999994, angulaire.z -7,571428571e-05
[5000 ms] base-mobile : moteur_gauche : 32,45 %
[5000 ms] monde : base : x -0,872 m, y 0,26 m, cap 38,2°
[15200 ms] cerveau : état : arrivee
```

**The simulated camera.** Every 200 ms, the world renders a frame from the robot's `camera`. MuJoCo casts one ray
per pixel and uses the sunlit colour of the shape it hits, or the sky if it hits nothing. The world publishes the
frame on the camera's topic as an `Image` message in `rgb8`. A node can process it with the same vision phrases
it uses for a real camera.

```humalis
noeud "chercheur" :
    variable consigne (Twist)

    recevoir vue (Image) sur "/image" :
        variable taches = taches de couleur rouge dans vue
        changer consigne.angulaire.z par 0 radians par seconde
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            changer consigne.angulaire.z par (cible.centre.x - vue.largeur / 2) * -0,01 radians par seconde

    publier consigne sur "/cmd_vel" toutes les 100 millisecondes
```

The `Image` message can hold up to 65,536 bytes. The simulator scales higher-resolution images down to fit, keeps
their proportions and logs the change once (`640 par 480` becomes `170 par 128`). Camera rendering currently
works in tests and in worlds launched by `humalis lancer` without `--voir`. Support for `--voir` and web pages is
pending.

**Checking in a test.** A test in a `*.test.humalis` file runs a simulation without a window, in virtual time, then
reads the pose of a robot or of a moving shape, its speed, its heading, a node's state and the contacts:

```humalis
test "la base contourne le mur et atteint la cible" dans le monde "salle" avec base_mobile et cerveau :
    simuler pendant 40 secondes
    verifier qu'aucun contact n'a eu lieu entre "base" et "mur"
    verifier que la position de "base" en x est superieure a 2,2 metres
    verifier que la vitesse de "base" est inferieure a 0,05 metres par seconde
    verifier que le cap de "base" est inferieur a 45 degres
    verifier que l'etat de cerveau est egal a "arrivee"
```

`humalis tester` looks for the world and the files of the named nodes in the project. The same simulation gives the
same log every time: a test that passes always passes.

**The simulation in a page.** The same world runs in a web page: MuJoCo (in WebAssembly) and the robot's programs (their
real C, compiled by Emscripten) run in the browser, in real time, and the Humalis 3D engine draws the world. Useful to
learn, to show, or to watch a test.

```humalis
page "atelier" :
    titre "La base dans la salle"
    simulation "salle" avec base_mobile et cerveau de 800 par 450
    bouton "Recommencer"
    quand l'utilisateur clique sur "Recommencer" :
        recommencer la simulation "salle"
```

`humalis compile atelier.humalis --cible web` looks for the world and the files of the named nodes in the project,
compiles the programs with [emsdk](https://emscripten.org) (its folder in the `EMSDK` variable) and puts MuJoCo, the
world and the programs in the produced site. The camera follows the first robot; a wheel is drawn as a box. Only the
web target shows a simulation for now. Other targets report the limitation with a line number.

**In Gazebo.** The same world and its robots are written for [Gazebo](https://gazebosim.org) Harmonic, the simulator of
the ROS ecosystem, with the real ROS 2 Jazzy nodes:

```sh
humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo --sortie salle-gz
cd salle-gz && docker compose up
```

The folder holds the world in SDF (`monde.sdf`), each robot in SDF (`modeles/`) and in URDF (`robots/`), the `ros_gz`
bridge (`pont.yaml`: the sensor and base topics), the ROS 2 launch file (`simulation.launch.py`), and a `compose.yaml`
that starts Gazebo (without a window, sensors rendered off-screen) and one container per node file. As with `humalis
lancer`, the given files bring the robots and the nodes, and `--monde` the world; without it, the robots are placed
alone on a ground. A board's node (the ESP32) does not go into Gazebo: the base is played there by Gazebo's differential drive, which follows
the commands the node received (`/cmd_vel`) and publishes its odometry in its place. The laser, the IMU, the camera
(at the same size as in the MuJoCo world) and the joints go through the bridge; a distance sensor and an imported robot
are played with `humalis lancer`.

---

## 42. Games in Godot

A game written in Humalis also compiles to a **Godot project**: `--cible godot` writes a complete Godot 4.6 project
(a text scene, GDScript scripts, Jolt physics) that opens in the Godot editor, can be edited there, runs there and
exports to every Godot platform. The same file still gives the web game and the apps: Godot is one more target, which
you choose or not.

```humalis
page "garden" :
    variable x = 40
    variable flowers = 0
    titre "The garden"
    texte "Flowers: {flowers}"
    scene "garden" de 640 par 360 avec description "A bee above a meadow" et fond "#cdeac0" :
        rectangle a 0, 300 de 640 par 60 avec couleur vert
        cercle a x, 120 de rayon 14 avec couleur jaune
    a chaque image :
        si la touche "droite" est enfoncee :
            changer x par x + 200 * ecart
        si la touche "gauche" est enfoncee :
            changer x par x - 200 * ecart
    quand l'utilisateur touche "garden" :
        changer flowers par flowers + 1
```

```sh
humalis compile garden.humalis --cible godot --sortie garden-godot
godot --path garden-godot
```

- **Godot 4.6 or newer** (free, MIT license). The target is tried on Godot 4.6 and 4.7.
- When Godot is installed, the command has it **import** the game's images, sounds and models right away: the project
  runs without going through the editor. It looks in `HUMALIS_GODOT`, `GODOT`, the `PATH`, then
  `/Applications/Godot.app`; `--sans-importer` skips this step.
- `--serveur https://…` gives the server of the multiplayer rooms; `--identifiant org.example.game` the game's store
  identifier; `--equipe ABCDE12345` the Apple Developer team, which the iOS export needs.
- The target is for games only: a file without a scene is refused, with the target to use instead (`web`, `apple`,
  `android`, `windows`).

**What the project contains.**

| File | Role |
|---|---|
| `project.godot` | the project settings: the window at the scene's size, 60 steps per second, Jolt physics |
| `principale.tscn` | the scene, as text; shapes written out in full are already in it: you see and move them in the editor |
| `jeu.gd` | the root script, in readable GDScript: the page's variables, `a chaque image`, the events, the drawing |
| `humalis*.gd` | the Humalis engine in GDScript: the same rules as on the other targets |
| `export_presets.cfg` | one export preset per platform (Project > Export) |
| `publier.sh`, `publier.ps1` | exporting from the command line |
| `images/`, `sons/`, `modeles/`, `decors/` | the game's files, copied as they are |

**What Godot shows.** 2D games (shapes, camera, tiles, particles, animations, collisions) and 3D games (cameras,
primitives, glTF models, materials, lights, shadows, sky, fog), physics (bodies, vehicles, characters, `pousser`,
`conduire`, on Jolt like the Humalis engine), sound and 3D sound, navigation, terrains, `.hscene` sets (one Godot scene
per set, loaded as the player moves), realistic rendering, water and wind, tasks and channels, saves and achievements
(in `user://`), and multiplayer through the rooms of your Humalis server. Math functions give the same result, to the
bit, as on the web.

**The interface.** `par-dessus la scene` and the page around the scene become `Control` nodes of a `CanvasLayer`: the
page sits at the top left, on a translucent light background, over the scene. A game translates these events there:
`a chaque image`, keys and gamepad, `quand l'utilisateur touche "…"`, `quand l'utilisateur clique sur "…"`,
`survole "…"`, `ecrit dans "…"`, `arrete d'ecrire dans "…"` (after the pause, or on the Enter key), `quand la page se
charge` and `quand un evenement "…" arrive` (the room).

```humalis
page "track" :
    variable message = "Ready?"
    titre "The track"
    scene 3d "track" de 800 par 450 avec description "A sunny track and a crate" et fond "ciel" :
        camera a 0, 4, 10 regardant 0, 0, 0
        plan a 0, 0, 0 de 40 par 40
        cube a 0, 0,5, 0 de 1 par 1 par 1
        lumiere du soleil venant de 1, -2, -1 avec intensite 3
        par-dessus la scene :
            texte "{message}" en bas
            bouton "Go" en bas a droite
    champ "Driver"
    quand l'utilisateur ecrit dans "Driver" :
        changer message par "Hello {champ "Driver"}"
    quand l'utilisateur clique sur "Go" :
        changer message par "Off you go, {champ "Driver"}!"
```

**A hand-written component for Godot.** When a game needs something Humalis cannot say yet (a sea animated by a
Godot shader, an effect tuned in the editor), write that piece for Godot and place it in the scene like a shape. One
line gives the web drawing and the Godot file:

```humalis
utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"

page "plage" :
    titre "La plage"
    scene 3d "plage" de 960 par 540 avec description "A beach at sunset" et fond "#f4a261" :
        camera a 0, 4, 9 regardant 0, 0, 0
        lumiere du soleil venant de -1, -2, -0,5 avec intensite 2
        cube a 2, 0,5, 0 de 1 par 1 par 1 avec couleur "#e9c46a"
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
```

For Godot, a script that extends a 3D node, or a `.tscn` scene saved by the editor:

```gdscript ocean.gd
extends MeshInstance3D

@export var hauteur_vagues := 0.0

func _ready() -> void:
	var plan := PlaneMesh.new()
	plan.size = Vector2(12, 12)
	mesh = plan
	var matiere := StandardMaterial3D.new()
	matiere.albedo_color = Color(0.05, 0.35, 0.75)
	material_override = matiere
```

- The file is copied into the project's `natif/` folder. The engine creates the node (`instantiate()` for a scene,
  `new()` for a script), places it and gives it its settings when they change: « hauteur des vagues » goes into the
  `hauteurVagues` property, or `hauteur_vagues`, if the node has it. A scene placed at a position written out in full
  is written into `principale.tscn`: you see it and move it in the editor.
- A joined scene names its neighbours with `res://natif/…` (its script, its textures): they are looked up next to it
  and joined too, with their `.uid` file when it is there (otherwise the uid is removed from the line, and Godot follows
  the path).
- On the web, the same component is a hand-written JavaScript drawing (WebGL 2), like those of `utiliser dessin 3d`;
  `sur apple`, `sur android` and `sur windows` give the app drawings the same way.
- Refused at compile time, with the line: a missing file, neither `.gd` nor `.tscn`, a path or a link leaving the game
  folder, a scene that does not start with `[gd_scene`, a script without `extends`, a `res://` leading nowhere in the
  project.
- A `utiliser dessin 3d` drawing also takes its Godot file, with the same checks:
  `utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur godot "./natif/fanion.gd"`. Without it, Godot opens the
  project without the drawing, and the compiler reports it as a warning.

**What the compiler says.** What Godot does not translate yet is reported with its line, never silently lost: a
warning when the game can do without it (a second scene, another page, a keyboard shortcut, a timer, a swipe gesture,
a submitted form, a web view, a map, a video, sun rays in the fog, blending two animations), an error when the game
depends on it (computing on the graphics card, `envoyer requete`, XML, archives, `en meme temps`, a sequence that
waits).

**Known differences.** Logic, 2D, paths and multiplayer smoothing are identical to the Humalis engine. Physics stays
within bounded differences (a vehicle steering at full lock can spin out on Jolt earlier than on the web). Realistic
rendering goes through Godot's image pipeline (AgX, glow, contact shadows, exposure): close tones, adjustable in the
inspector, not identical to the pixel. In a field, two keystrokes arriving within the same frame (1/60 s) count once.

**Exporting and publishing.** `export_presets.cfg` prepares each platform; `publier.sh` exports it from the command
line (on Windows: `.\publier.ps1`). You need Godot's **export templates** (Editor > Manage Export Templates).

```sh
sh garden-godot/publier.sh macos     # exports/macos/garden.zip: the Mac app, universal
sh garden-godot/publier.sh web       # exports/web/index.html
sh garden-godot/publier.sh tout      # every platform this machine can build
```

A multiplayer game whose server uses `http://` (localhost included) is not published: compile it again with
`--serveur https://…`. For a trial, `HUMALIS_DEBOGAGE=1` accepts it.

| Platform | File | Good to know |
|---|---|---|
| `macos` | `exports/macos/<game>.zip` | universal (Apple silicon and Intel); `HUMALIS_SIGNATURE` signs with your certificate, the App Store Connect key (`HUMALIS_ASC_CLE`, `HUMALIS_ASC_CLE_ID`, `HUMALIS_ASC_EMETTEUR`) notarizes it |
| `windows` | `exports/windows/<game>.exe` | a single file, data included |
| `linux` | `exports/linux/<game>.x86_64` | a single file |
| `web` | `exports/web/index.html` | no threads: any host serves it, with no special header |
| `android` | `exports/android/<game>.apk` | the Android SDK and a JDK in Godot's settings; signed with `GODOT_ANDROID_KEYSTORE_RELEASE_PATH`, `…_USER`, `…_PASSWORD`, otherwise the debug APK |
| `play` | `exports/play/<game>.aab` | the AAB the Play Store asks for, built by Gradle (only on request: `tout` does not build it); signed with your upload key, through the same variables, refused without them |
| `ios` | `exports/ios/<game>.ipa` | on a Mac with Xcode, the project compiled with `--equipe` |

`HUMALIS_VERSION=1.2.0` sets the game's version, `HUMALIS_NUMERO=12` its build number (Android), `HUMALIS_DEBOGAGE=1`
a debug build. `GODOT` gives Godot's path if it is not in the `PATH`.

**The Play Store AAB.** Google asks for an AAB for a new app; Godot only produces one with its Gradle build.
`sh publier.sh play` installs Godot's build template into `android/build` the first time (ignored by Git, never
exported), then builds the AAB. Godot's settings need the Android SDK and a JDK 17; `GRADLE_USER_HOME` chooses where
Gradle keeps its files. The upload key only comes from the environment, never from the project:

```sh
keytool -genkeypair -v -keystore ~/cles/envoi.keystore -alias envoi -keyalg RSA -keysize 2048 -validity 10000
GODOT_ANDROID_KEYSTORE_RELEASE_PATH=~/cles/envoi.keystore GODOT_ANDROID_KEYSTORE_RELEASE_USER=envoi \
  GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD=… sh jardin-godot/publier.sh play
```

**The game's icon.** With a `site` block and its logo (a square PNG, 1024 × 1024 preferably), every export's icon is
taken from it, in the sizes each platform asks for, stored in `icones/`:

```humalis
site :
    nom "Le jardin"
    logo "./logo.png"

page "jardin" :
    titre "Le jardin"
    scene "jardin" de 640 par 360 avec description "A bee above a meadow" et fond "#cdeac0" :
        cercle a 320, 120 de rayon 14 avec couleur jaune
```

| Platform | Icon |
|---|---|
| the project | `icone.png` (1024): the game window, and the web |
| macOS | `macos.icns`, from 16 to 1024 points: the logo on a rounded square of the background colour, in macOS proportions |
| Windows | `windows.ico`, from 16 to 256 points, placed in the `.exe` by Godot |
| Android (APK and AAB) | 192 points, and the 432 adaptive icon: the logo in the safe zone, a background, the silhouette (if the logo has transparency) |
| iOS | 1024 points, opaque (the App Store refuses transparency); Godot derives the other sizes |

The background of the macOS icon, of the adaptive icon and of iOS is the colour of the logo's edge when it is opaque up to the edge,
otherwise the scene's background. Without a logo, or with a logo that is not a square PNG (reported as a warning), the
game keeps the neutral icon: a white gamepad on the scene's background.

---

## 43. Computer vision

Vision phrases turn an image to greyscale, resize or blur it, detect edges, find colour blobs, line segments, QR codes, ArUco/AprilTag markers and objects via ONNX models, calibrate the camera, compute average optical flow between two frames, read a pixel and save the result. The same engine — OpenCV 5.1.0, Apache 2.0 licensed — runs everywhere: compiled to WebAssembly for the web, desktop, server and Node programs, native C for `--cible programme --natif` and `ros2`, and official OpenCV builds for Apple, Android and Windows.

Microcontrollers (`esp32`) and Godot clearly reject vision phrases at compile time.

### Processing an image in a program

An image can come from the bytes of a file (`lire les octets du fichier "…"`), a photo taken from a page (`photo dans …`), an image file selected by the user (`fichier "…" dans … accepte images`), or an `Image` message received by a ROS 2 node.

```humalis
programme :
    lire les octets du fichier "scene.png" dans img
    variable gris = niveaux de gris de img
    variable petite = gris redimensionnee a 320 par 240
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    variable p = pixel de img a 10, 20
    afficher "Image {petite.largeur}x{petite.hauteur}, pixel ({p.rouge}, {p.vert}, {p.bleu})"

    variable rouges = taches de couleur rouge dans img
    variable precises = taches de couleur "#d03030" a 20 pres dans img
    si rouges n'est pas vide :
        variable cible = la plus grande de rouges
        afficher "Tache : centre ({cible.centre.x}, {cible.centre.y}), surface {cible.surface}"

    variable segs = lignes dans contours
    pour chaque s dans segs :
        afficher "Ligne ({s.debut.x}, {s.debut.y}) -> ({s.fin.x}, {s.fin.y}), angle {s.angle}"

    variable qrs = codes qr dans img
    pour chaque q dans qrs :
        afficher "QR : {q.texte}"

    enregistrer contours dans "bords.png"
```

### Markers, camera calibration, ONNX objects and optical flow

Detect ArUco (4×4, 5×5, 6×6) and AprilTag (36h11, 16h5, 25h9) markers, calibrate a camera from chessboard views (`columns × rows` squares, i.e. `(columns - 1) × (rows - 1)` inner corners), run ONNX object detection via OpenCV DNN, or compute average optical flow between two frames:

```humalis
programme :
    lire les octets du fichier "damier1.png" dans d1
    lire les octets du fichier "damier2.png" dans d2
    variable photos = [d1, d2]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
    variable cam_json = en json de etalonnage
    ecrire cam_json dans le fichier "camera.json"

    lire les octets du fichier "vue1.png" dans img1
    lire les octets du fichier "vue2.png" dans img2
    variable tags = marqueurs dans img1
    pour chaque m dans tags :
        afficher "Marqueur {m.numero} au centre ({m.centre.x}, {m.centre.y})"
        si m.position n'est pas rien :
            afficher "Pose : ({m.position.x}, {m.position.y}, {m.position.z}) m, lacet {m.orientation.z} deg"

    variable objs = objets dans img1 avec le modele "modeles/yolo.onnx"
    pour chaque o dans objs :
        afficher "Objet {o.etiquette} ({o.confiance}) : {o.boite.largeur}x{o.boite.hauteur}"

    variable flux = mouvement entre img1 et img2
    afficher "Flux moyen : ({flux.x}, {flux.y}) px, amplitude {flux.amplitude}"
```

- **Calibration** computes the camera intrinsics (`fx`, `fy`, `cx`, `cy` and the 3×3 `matrice`), five `distorsion` coefficients, the image dimensions (`largeur`, `hauteur`) and the RMS error `erreur` in pixels. The command `etalonner la camera … dans etalonnage` also applies that calibration to 3D marker pose estimation (`position` in metres and `orientation` in degrees). Use `en json de etalonnage` to save the record as JSON and `lire json` to read it back.
- **ONNX models**: just like on-device AI, every `.onnx` model used with `objets dans img avec le modele "…"` must declare its SHA-256 hash (and optional `etiquettes`, defaulting to the 80 COCO labels) in `humalis.modeles.json`. Missing entries or mismatched hashes are rejected before loading. In an iPhone, Android or Windows app, the model is fetched at compile time (next to the program, or from its address; 256 MB at most), verified, then shipped inside the app: it works offline.

### In a page or on a ROS 2 robot

In a web, desktop, Apple or Android page, the same phrases directly process a photo taken with the device or a chosen image file.
For iPhone, iPad and Mac, Humalis builds OpenCV once on your Mac (with Xcode and CMake, about ten minutes); the app then requires a Mac with Apple silicon.

```humalis
page "inspection" :
    titre "Inspection visuelle"
    variable cliche = rien
    variable resume = ""
    texte resume
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        photo dans cliche
        variable gris = niveaux de gris de cliche
        variable taches = taches de couleur rouge dans cliche
        variable qrs = codes qr dans cliche
        changer resume par "{gris.largeur}x{gris.hauteur} : {nombre de taches} taches, {nombre de qrs} codes QR"
        enregistrer gris dans "apercu.png"
```

In a ROS 2 node, an incoming `Image` topic message can be passed straight to vision operations:

```humalis
noeud "suiveur" :
    variable cmd (Twist)
    recevoir img (Image) sur "/camera/image_raw" :
        variable taches = taches de couleur rouge dans img
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            variable erreur = (cible.centre.x - img.largeur / 2) / img.largeur
            changer cmd.lineaire.x par 0,2 metres par seconde
            changer cmd.angulaire.z par -erreur * 1,5 radians par seconde
            publier cmd sur "/cmd_vel"
```

### Summary of phrases and fields

| Phrase | Result |
|---|---|
| `niveaux de gris de img` | new greyscale `image` |
| `img redimensionnee a 320 par 240` | new resized `image` |
| `flou de img de 5 pixels` | new Gaussian-blurred `image` |
| `bords de img` | new Canny edge `image` |
| `taches de couleur rouge dans img` | list of `{ centre: { x, y }, surface, boite: { x, y, largeur, hauteur } }` sorted by decreasing area |
| `taches de couleur "#d03030" a 20 pres dans img` | same list around a hex colour within tolerance (0 to 255) |
| `la plus grande de taches` | blob with the largest area |
| `lignes dans img` | list of `{ debut: { x, y }, fin: { x, y }, angle }` (Hough segments) |
| `codes qr dans img` | list of `{ texte, centre: { x, y }, boite: { x, y, largeur, hauteur } }` |
| `marqueurs dans img` | list of `{ numero, coins, centre, position, orientation }` (ArUco & AprilTag; `position` in metres and `orientation` in degrees when calibrated, otherwise `rien`) |
| `etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage` | record `{ largeur, hauteur, fx, fy, cx, cy, matrice, distorsion, erreur }` (also activates 3D pose estimation) |
| `objets dans img avec le modele "modeles/yolo.onnx"` | list of `{ etiquette, confiance, boite }` (OpenCV DNN, ONNX model verified by SHA-256 via `humalis.modeles.json`) |
| `mouvement entre img1 et img2` | record `{ x, y, amplitude, angle }` (average Farneback optical flow in pixels and degrees) |
| `img.largeur`, `img.hauteur` | image dimensions in pixels |
| `pixel de img a x, y` | record `{ rouge, vert, bleu }` (integers 0–255) |
| `enregistrer img dans "vue.png"` | writes the image to a project-relative path |

### Security

- **Dimensions bounded before decoding**: image headers are inspected before decoding to reject image bombs (width and height capped at 8,192 px, total pixels capped at 67,108,864).
- **Allow-listed formats**: only PNG, JPEG (`.jpg`, `.jpeg`), WebP and BMP are accepted; disallowed formats (such as SVG) are rejected before decoding and when saving.
- **Paths confined to the project**: `enregistrer img dans "…"` rejects absolute paths, URLs and `..` traversal.
- **Pinned integrity**: OpenCV 5.1.0 sources, the bundled WebAssembly build and official archives are verified against pinned SHA-256 hashes; every ONNX model passed to `objets dans … avec le modele "…"` is verified against its SHA-256 hash in `humalis.modeles.json` before loading.

---

## 44. 3D scenes in Unreal Engine 5

A 3D scene written in Humalis also compiles to an **Unreal Engine 5.9 project**: `--cible unreal` writes a native
text-based project (`.uproject`, `Config/*.ini` with Lumen, Nanite and Virtual Shadow Maps, editor Python scripts,
`construire.sh`, `construire.ps1`, `LISEZMOI.md`), with no C++ required for static staging. The same file still compiles
to `--cible web`, `--cible godot`, `--cible apple`, `--cible android` and `--cible windows`.

```humalis
page "studio" :
    materiau "chrome" avec couleur "#dce2ea" et metal 1 et rugosite 0,15
    materiau "neon" avec couleur "#101010" et lueur 5 de couleur "#3cc8ff"
    titre "My studio"
    scene 3d "studio" de 1280 par 720 avec description "A 3D scene with studio lighting" :
        rendu realiste avec halo 0,4
        camera a 0, 2,5, 8 regardant 0, 1, 0 avec champ de vision 55 degres
        mise au point a 8 metres avec flou 0,35
        ciel avec heure 17 et nuages 0,3
        lumiere du soleil venant de 0,6, -1, -0,5 avec intensite 3 et ombres sur 40 metres
        projecteur a -4, 4, 3 regardant 0, 1, 0 avec angle 35 degres et intensite 4 et couleur "#ffe6c4" et portee 16 metres et ombres
        panneau lumineux a 4, 3, 2 de 3 par 1,5 regardant 0, 1, 0 avec intensite 3 et couleur "#d8ecff" et portee 14 metres
        plan a 0, 0, 0 de 20 par 20 avec couleur "#8a8072"
        cube a -1,5, 1, 0 de 2 par 2 par 2 avec materiau "chrome" et rotation 0, 45, 0 degres
        sphere a 2, 1, -1 de rayon 1 avec materiau "neon" sans ombre
```

```sh
humalis importer-blender villa.blend --sortie villa.glb
humalis compile studio.humalis --cible unreal --sortie studio-ue
sh studio-ue/construire.sh --apercu
humalis filmer studio.humalis --sequence presentation --cible unreal --sortie film.mp4
humalis filmer studio.humalis --sequence presentation --cible unreal --format prores --sortie film.mov
```

- **Unreal Engine 5.9 or newer.** If it is installed, the command builds the project by itself, without opening a window: all
  you have to do is open it. The first scene is in `/Game/Cartes/Principale`, each other 3d scene has its own map, and
  sequences are in `/Game/Sequences/`.
- **Is Unreal somewhere else?** Put its folder in the `HUMALIS_UNREAL` environment variable. To write the project without
  starting Unreal, add `--sans-importer`.
- **Filming a sequence.** `humalis filmer` renders a `sequence` as a video, without opening a window. `--format` picks `mp4`,
  `prores` or `images` (one PNG image per frame). FFmpeg puts the video and its music together; without it, pick `images`.
- **Pick the quality with `--qualite`**: `apercu` is fast, `haute` is sharper, `cinema` adds motion blur (this is the default),
  and `photo` follows every ray of light, more slowly.
- **A film has limits.** Five minutes at most, unless you change `--duree-max`. Rendering stops after `--delai-max`, and it
  needs 20 GiB free on the disk.
- **Converting a Blender model.** `humalis importer-blender model.blend --sortie model.glb` needs Blender 5.2 LTS or newer; if
  it is not found, put its path in `HUMALIS_BLENDER`.
- **A `.blend` file can contain programs**: Humalis never runs them. If the file reads images stored outside its folder, it is
  refused, with their list, because they would go into the model. For a file of your own, add `--avec-fichiers-exterieurs`.
- **It needs a 3d scene.** For a 2d scene, use `--cible godot` or `--cible web`.
- **Positions, rotations and colours are converted** for Unreal: you keep your metres and degrees.
- **Memory.** C++ builds adapt to the computer: one file at a time per 8 GB of memory, never more than the number of cores.
- **On a Mac**, rendering without a window needs an Xcode component, installed once:
  `xcodebuild -downloadComponent MetalToolchain`.

**What the project contains.**

| File | Role |
|---|---|
| `<Name>.uproject` | Unreal Engine 5.9 descriptor, no C++ module, `PythonScriptPlugin`, `EditorScriptingUtilities`, `Interchange`, `LevelSequenceEditor`, `SequencerScripting` and `MovieRenderPipeline` enabled |
| `Config/DefaultEngine.ini` | Lumen (GI & reflections), Nanite, Virtual Shadow Maps, SM6 (Metal, DirectX 12, Vulkan), default map `/Game/Cartes/Principale` |
| `Config/BuildConfiguration.xml` | optional setting for a computer with little memory |
| `Scripts/donnees_scene.json` | scene data serialized as strict JSON, with no manual string interpolation in Python |
| `Scripts/construire_projet.py` | editor Python script that imports glTF models (Interchange + Nanite), builds materials, lights, realistic post-processing, terrains, `.hscene` sets and HISM instances, and saves `.umap` levels |
| `Scripts/capturer_apercu.py` | offscreen capture (`-RenderOffScreen`) from the scene camera to `Rendus/apercu.png` |
| `Scripts/donnees_sequences.json`, `Scripts/construire_sequences.py` | `sequence` tracks (camera, focal length, aperture, focus distance, sun, exposure, objects, `.glb` animations, fades, music) assembled as `ULevelSequence` assets |
| `Scripts/rendre_sequence.py` | offscreen Movie Render Queue driver (`apercu`, `haute`, `cinema`, `photo` Path Tracer) with warm-up frames and clean editor shutdown |
| `construire.sh`, `construire.ps1` | command-line assembly (and `--apercu` / `-Apercu` for offscreen capture) |
| `filmer.sh`, `filmer.ps1` | offscreen sequence rendering followed by FFmpeg encoding (`.mp4`, `.mov` ProRes or `images`) |
| `LISEZMOI.md` | instructions and transparent Epic Games license summary |

**Unreal Engine license (Epic Games).** Unlike Godot (MIT open source), Unreal Engine is distributed under Epic Games'
proprietary license (`unrealengine.com/license`): free under $1M gross revenue; 5% royalty above $1M for games and
interactive apps; $1,850/seat/year for non-game use (linear video, architecture, automotive) only when company annual
gross revenue exceeds $1M (free below that, with no royalties on rendered videos).

**What the target translates.** The complete Unreal Engine 5.9 project and its 3D levels: primitives (`cube`, `sphere`, `plan`), `.glb`/`.gltf` models via Interchange with automatic Nanite,
full PBR materials (albedo, metallic, roughness, normal, emissive, transparency, alpha clip, `ClearCoat` varnish,
translucency/glass), camera and `mise au point` (`CineCameraActor`), sun, point lights, ambient light, `projecteur`
(`ASpotLight`), `panneau lumineux` (`ARectLight`), physical or HDR sky, fog (including volumetric rays), `rendu realiste`
(Lumen, Virtual Shadow Maps, exposure, bloom, ambient occlusion, `.cube` colour table converted to a 256×16 PNG LUT),
`lumiere indirecte` (and `qui suit le soleil`), `reflets` (`BoxReflectionCapture`), `eau` (translucent water material
with refraction and waves), `vent` (`WindDirectionalSource` + `avec feuillage`), `terrain` (`.glb` mesh and 35°–45°
slope blend), `.hscene` sets (`decor` / `morceau` + `repere`), and instances (`HierarchicalInstancedStaticMeshComponent`).
It also assembles `ULevelSequence` assets (`/Game/Sequences/`) and renders offscreen videos through Movie Render
Queue + FFmpeg (`humalis filmer`, `humalis importer-blender`). An interactive
game also gets a C++ module: logic, input, interface, sounds, sequences, saved games and Chaos physics. Every project
packages for macOS, Windows, Linux, iOS and Android. A complete example, "The Villa and the Coupé", comes further down.

### Interactive games in Unreal (C++ module)

An **interactive** program — `a chaque image`, events, keys, an interface `par-dessus la scene`, physics — also gets a
**C++ module** (`Source/<Name>/`), compiled by Unreal (UnrealBuildTool, with Xcode on macOS, Visual Studio on Windows,
Clang on Linux). A scene without interaction stays C++-free: it opens and renders without a compiler. The same file as a
game for the web or Godot compiles as is:

```humalis
page "escalier" :
    materiau "pierre" avec couleur "#8d8a84" et rugosite 0,9
    variable heros = fiche avec x 0 et y 0 et z -2 et au_sol faux
    variable balle = fiche avec x 3 et y 2 et z 0
    titre "Escalier"
    scene 3d "escalier" de 800 par 500 avec description "Un personnage au pied d'un mur, une balle à sa droite" et fond "ciel" :
        camera qui suit heros a 6 metres derriere sans traverser les murs
        plan a 0, 0, 0 de 30 par 30 avec materiau "pierre"
        cube a -1,8, 1, 2 de 0,4 par 2 par 6 avec materiau "pierre"
        personnage a heros.x, heros.y, heros.z de 1,8 metres
        sphere a balle.x, balle.y, balle.z de rayon 0,4 avec couleur "#e8a33c" et masse 1 et rebond 0,6
    a chaque image :
        si la touche "gauche" est enfoncee :
            deplacer heros de 3 * ecart, 0, 0
        si la touche "espace" est enfoncee et heros.au_sol est vrai :
            pousser heros de 0, 5, 0
        appliquer une force de -4, 0, 0 a balle
```

```sh
humalis compile escalier.humalis --cible unreal --sortie escalier-ue
sh escalier-ue/construire.sh       # compiles the module, assembles the level, imports models and sounds
sh escalier-ue/jouer.sh            # runs the game (or: sh jouer.sh --hors-ecran 300)
```

- **The logic** (`HumalisLogique.cpp`) is translated to readable C++20: variables, records, lists, functions, texts,
  JSON, files, errors with their Humalis line, exact mathematics (the same results, bit for bit, as the other targets).
  `a chaque image` runs 60 times per second, at a fixed step, before physics.
- **Input** goes through Enhanced Input: the language's named keys, the gamepad (buttons, triggers, sticks), the mouse
  and the finger (`l'utilisateur touche …`, `point`).
- **The interface** (`par-dessus la scene` and the page around the scene) is built with UMG: titles, texts, buttons,
  fields, progress bars, badges and counters, laid out at the nine screen places.
- **Sounds**: `jouer le son "choc.wav"`, `… depuis mur` (3D sound attenuated with distance), music, placed sources
  (`son "…" a x, y, z`), `murs qui etouffent le son` (ray occlusion). Unreal imports sounds as WAV.
- **Sequences**: `jouer la sequence "presentation"` plays the `ULevelSequence` asset that `construire.sh` assembles
  (`/Game/Sequences/<Name>`); while it plays, the sequence holds the camera.
- **Saved games and achievements**, and remembered variables, are kept in an Unreal save game (`USaveGame`).
- **Physics** is **Chaos**: rigid bodies (mass, `rebond`, `frottement`), vehicles from the `ChaosVehiclesPlugin` (engine,
  automatic gearbox, suspension and brakes tuned like the Humalis engine's), characters (`ACharacter`), `pousser`,
  `appliquer une force`, `conduire`, `deplacer`, `vitesse de`, `ce que touche le rayon depuis …`, `si caisse touche mur`,
  and the follow camera `sans traverser les murs`.
- **The world**: `hauteur du terrain` is read by a ray on the placed terrain; `la zone … est chargee` is always true
  (Unreal loads the whole level); `chemin de … a …` goes straight (no navigation yet, a warning says so).
- **Animations and a changing world**: a model `avec animation "rouler"` plays its `.glb` animation (imported by
  Interchange with its skeletal meshes), at its speed, looping or `sans boucle`; the sky (the hour turns the sun, the
  clouds), the fog and the water follow the game when their values change.
- **Gamepads 2 to 4** (`axe horizontal de la manette 2`, `le bouton "a" de la manette 3`): one local player per gamepad,
  in the same view.
- **Multiplayer rooms** (`rejoindre le salon`, `creer un salon`, `partager … avec le salon`, `envoyer evenement … au
  salon`, `quand un evenement … arrive`, `joueurs du salon`): the same protocol as Godot and the web, to your Humalis
  server (`--serveur https://…` at compile time). Unreal's WebSocket client sends `http://<server host>` as its origin,
  without the port: the command prints the exact value to add to `HUMALIS_WEBSOCKET_ORIGINES` on the server (for
  example `http://jeux.exemple.fr`), and so does the project's README. The server's rule does not change: an origin
  that is not listed is refused.
- **What is not translated is refused with its line**, before anything is written: tasks and channels (a game never
  waits), dates, networking, GPU compute.

**Measured differences with the Humalis engine (Jolt).** A free fall follows the same trajectory within a millimetre; a
bounce reaches the same height within 7 cm; at rest, Chaos places a ball in contact with the ground, Jolt 2 cm lower (its
collision margin). A car tuned the same way (500 N·m, five gears, 1,500 N·m brakes per wheel) reaches the same speed
after 3 seconds (within 0.2%) and brakes over a similar distance (within 5%); a character jumps within 6 cm. Chaos's
engine, gearbox and tyres remain its own: trajectories are close, not bit-identical.

### Packaging the game (macOS, Windows, Linux, iOS, Android)

Every Unreal project produced has `publier.sh` (macOS, Linux) and `publier.ps1` (Windows), which package the game as a
standalone application through `RunUAT BuildCookRun`:

```sh
sh jeu-ue/publier.sh macos          # Empaquetage/Mac/<Name>.app
sh jeu-ue/publier.sh ios            # on a Mac, with HUMALIS_EQUIPE (the Apple Developer team)
sh jeu-ue/publier.sh android        # with ANDROID_HOME and NDKROOT
.\jeu-ue\publier.ps1 windows        # on Windows
```

- A platform whose Unreal module is not installed (Epic Games Launcher: Options > Target Platforms), or that the
  machine cannot build (Windows from a Mac, iOS outside a Mac), is refused clearly, before anything runs.
- A multiplayer game whose server uses `http://` (localhost included) is not packaged in `Shipping`: compile it again
  with `--serveur https://…`. For a trial, `HUMALIS_CONFIGURATION=Development` accepts it.
- `HUMALIS_CONFIGURATION`: `Shipping` by default, or `Development` (logs and console); `HUMALIS_VERSION`: the game's
  version. Its identifier is given at compile time, as for Godot (`--identifiant org.exemple.jeu`,
  `local.humalis.<name>` without it).
- **Icons** come from the `site` block logo (a square PNG, 1024 × 1024 ideally), as for Godot: macOS icon catalog,
  Windows `Application.ico`, iOS icon without transparency, Android and Linux icons.
- **macOS signing**: `HUMALIS_SIGNATURE="Developer ID Application: …"` signs the nested code, then the application, with
  the hardened runtime; `HUMALIS_ASC_CLE`, `HUMALIS_ASC_CLE_ID` and `HUMALIS_ASC_EMETTEUR` (the App Store Connect key)
  notarize it. No certificate, team or password is ever written into the project.

### The way out to Unreal (`sur unreal`)

What Humalis cannot draw is written in C++, in an Unreal class that inherits from `AActor`:

```humalis
utiliser composant "Ocean" sur web "./ocean.js" et sur unreal "./natif/Ocean.cpp"

page "plage" :
    titre "Plage"
    scene 3d "plage" de 800 par 500 avec description "Une mer qui ondule" :
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
    a chaque image :
        tourner la camera de 0,1
```

`Ocean.cpp` and its neighbouring header `Ocean.h` are copied to `Source/<Name>/Natif/`; the game places the actor in the
scene and gives each setting to the property of the same name, in title case: `hauteur des vagues` sets
`UPROPERTY() double HauteurVagues`. The phrase also works with `utiliser dessin 3d "Fanion" … et sur unreal
"./natif/Fanion.cpp"`.

### Security of the Unreal target

An Unreal project reads files that come from elsewhere (models, sets, colour tables, Blender files) and runs tools
(Unreal, Blender, FFmpeg, RunUAT): every input is checked before anything is written.

- **Files stay inside the project.** Every `.glb`, `.gltf`, `.hscene`, `.cube`, sound or C++ file (`sur unreal`) is read
  through the project's confined resolution: `../`, a symbolic link leaving the folder, a hidden folder or a remote
  address (`https://`, `file://`) inside a `.gltf` are refused with the line. So are a truncated `.glb`, an oversized
  `.cube` table and a set that names a model outside the project.
- **No name becomes code.** Page, scene, sequence and shot names, and texts, go into Unreal's Python, the `.ini` files,
  the scripts and the C++ as escaped data: a name containing quotes, line breaks or a shell command stays a name.
- **Blender runs nothing.** `humalis importer-blender` always starts Blender with `--background --factory-startup
  --disable-autoexec`: a `.blend` that embeds an auto-run script is converted without the script running.
- **A project folder you received is code.** Unreal runs by itself what it finds in a project: `Content/Python`, the
  plugins in `Plugins/`, startup settings. If the output folder (or the one given to `filmer --projet`) contains code that
  Humalis did not write, the command lists it before starting Unreal. It does not stop Unreal, and cannot recognise an
  already compiled C++ module (`Binaries/`): someone else's project is recompiled in a new folder, from its `.humalis`
  file.
- **What Unreal sends and opens.** During the launches made by Humalis, the engine's web calls (including Epic's usage
  statistics) and the editor's message bus and trace server are turned off; your editor settings do not change. A crash
  report, if there is one, follows the editor's setting. Two doors of the engine stay open on the network, and no Humalis
  option closes them: its trace control (port 1985) and its Zen cache (port 8558, which stays open after the editor). On a
  network you do not control, keep the firewall on or disconnect while rendering.
- **Video rendering is bounded.** `humalis filmer` refuses a sequence longer than 5 minutes (unless `--duree-max`), stops
  Unreal past `--delai-max`, and keeps 20 GiB free on every disk it writes to (the images' disk and the video's). The
  output carries its format's extension (`.mp4`, `.mov`, a folder for images): a typo cannot overwrite another file.
- **The game withstands the data it receives.** A JSON it reads (a saved game, a room message relayed by the server) is
  refused beyond 512 nested levels; an oversized list or running out of memory becomes a Humalis error, shown with its
  line, and the game goes on.
- **Packaging only receives checked settings**: `HUMALIS_VERSION` (numbers and dots) and `HUMALIS_EQUIPE` (ten letters
  and digits) are checked before RunUAT starts; no certificate, team or password is written into the project.

### A complete example: the Villa and the Coupé

`exemples/cinema/villa/` brings architecture and cars together: an architect's house (concrete, large glass walls, a
pool, a wooden deck, spotlights set into the canopy) and a coupé with varnished paint, parked in the driveway, with its
`"phares"` (headlights) and `"roues"` (wheels) animations. The models come from Blender, through a reproducible script
(`blender -b --factory-startup -P fabriquer-villa.py`).

```humalis
site :
    nom "La Villa et le Coupé"

page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 20
    variable parcours = [fiche avec x 5 et y 1,8 et z 10, fiche avec x 10 et y 2,6 et z 12, fiche avec x 16 et y 4 et z 16]
    variable oliviers = [fiche avec x -9 et y 0 et z 3, fiche avec x 9 et y 0 et z -2, fiche avec x -7 et y 0 et z -8]

    titre "La Villa et le Coupé"
    texte "Une villa d'architecte et un coupé verni, filmés au soleil couchant en trois plans."

    scene 3d "villa" de 1920 par 1080 avec description "Une villa d'architecte et un coupé verni au soleil couchant" :
        rendu realiste avec halo 0,4
        lumiere indirecte qui suit le soleil
        etalonnage "soir-dore.cube" a 60 %
        ciel avec heure 17,5 et nuages 0,25
        lumiere du soleil venant de 0,7, -0,55, 0,45 avec intensite 3 et ombres sur 80 metres
        brouillard entre 30 et 200 metres avec rayons du soleil
        vent venant de 1, 0, 0,3 avec force 0,3
        camera a 16, 3,5, 20 regardant 0, 2, 0 avec focale 35 millimetres et ouverture 4
        projecteur a -2, 3,4, 2 regardant -2, 0, 2 avec angle 50 degres et intensite 6 et couleur "#ffdfae" et portee 12 metres et ombres
        panneau lumineux a 0, 4,5, 6 de 4 par 1,2 regardant 0, 0,8, 6 avec intensite 5 et couleur "#eef6ff"
        modele "villa.glb" a 0, 0, 0
        modele "coupe.glb" a voiture.x, voiture.y, voiture.z avec rotation 0, voiture.rotation, 0 degres
        modeles "olivier.glb" selon oliviers avec feuillage
        eau a 7, 0,05, 2,5 de 8 par 3,4 avec couleur "#1e5f68" et vagues 0,08
        reflets a 0, 2, 0 dans 24 par 6 par 20 metres

    sequence "presentation" de 1920 par 1080 a 24 images par seconde :
        qualite cinema
        plan "arrivee" de 0 a 5 secondes :
            deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce
            regler focale a 35 millimetres
            animer heure du ciel de 16,5 vers 18,5
            fondu depuis noir pendant 0,8 seconde
        plan "voiture" de 5 a 9 secondes :
            tourner camera autour de voiture a 11 metres et hauteur 1,8 metres de -30 a 45 degres
            regler focale a 85 millimetres et ouverture a 2,8
            mise au point sur voiture
            jouer animation "phares" sur voiture a 5,5 secondes
        plan "depart" de 9 a 12 secondes :
            deplacer camera sur chemin parcours regardant voiture avec courbe douce
            regler focale a 35 millimetres et ouverture a 4
            fondu vers noir pendant 1 seconde
```

```sh
humalis lancer villa.humalis                                    # the preview, in the browser
humalis filmer villa.humalis --cible unreal --sortie villa.mp4  # the film, through Unreal Engine
humalis filmer villa.humalis --cible unreal --qualite apercu --sortie essai.mp4
```

The same file plays in the browser (the sequence starts when the page opens) and becomes a film through Unreal: the
three shots, the sky's hour going down, the focus on the coupé and its headlights turning on.

---

## French keywords at a glance

| Humalis | English |
|---|---|
| `page`, `titre`, `soustitre`, `texte` | page, title, subtitle, text |
| `image`, `bouton`, `lien … vers` | image, button, link … to |
| `champ`, `formulaire`, `choix`, `liste deroulante`, `case a cocher` | field, form, choice, drop-down, checkbox |
| `section`, `bloc`, `ligne`, `colonne`, `grille` | section, box, row, column, grid |
| `entete`, `pied`, `menu`, `fil d'Ariane` | header, footer, menu, breadcrumb |
| `onglets`, `deroulant`, `accordeon`, `carrousel`, `fenetre` | tabs, collapsible, accordion, carousel, dialog |
| `icone`, `etoiles`, `compteur`, `progression`, `chargement` | icon, stars, stepper, progress bar, loading |
| `graphique`, `carte`, `marqueur`, `audio`, `video`, `fichier` | chart, map, marker, audio, video, file |
| `avec … et …` | with … and … |
| `couleur`, `fond`, `taille`, `nom`, `style` | colour, background, size, name, CSS class |
| `desactive`, `desactive si` | disabled, disabled if |
| `variable`, `calcul`, `constante`, `fiche` | variable, computed value, constant, record |
| `vrai`, `faux`, `rien` | true, false, nothing |
| `si`, `sinon`, `et`, `ou`, `n'est pas`, `non` | if, otherwise, and, or, is not, not |
| `est egal a`, `est superieur a`, `est inferieur a`, `est vide`, `contient` | equals, greater than, less than, is empty, contains |
| `pour chaque … dans` | for each … in |
| `ajouter … à`, `retirer … de`, `nombre de` | add … to, remove … from, count of |
| `trier … par`, `dont`, `grouper … par` | sort … by, whose (filter), group … by |
| `repeter … fois`, `tant que`, `selon … cas` | repeat … times, while, switch … case |
| `fonction … avec`, `rendre` | function … with, return |
| `quand`, `l'utilisateur clique sur`, `la page se charge` | when, the user clicks on, the page loads |
| `le formulaire … est soumis` | the form … is submitted |
| `afficher`, `montrer`, `cacher`, `changer … par` | show a message, show, hide, change … to |
| `rediriger vers`, `revenir vers` | go to, go back to |
| `envoyer requete vers … dans … avec` | send a request to … into … with |
| `essayer`, `si erreur` | try, if error |
| `confirmer`, `copier`, `partager` | confirm, copy, share |
| `noter` | log (development console only) |
| `apres … secondes`, `toutes les … secondes` | after … seconds, every … seconds |
| `partagee`, `memorisee` | shared, remembered |
| `serveur`, `donnee`, `route`, `source` | server, data type, route, external API |
| `tout le monde`, `connecte`, `seul admin` | everyone, logged-in users, admins only |
| `lire`, `creer`, `modifier`, `supprimer` | read, create, update, delete |
| `seul son auteur`, `donnees de depart pour`, `avant` | only its author, starting data for, formerly |
| `se connecter`, `se deconnecter`, `utilisateur` | log in, log out, user |
| `langues`, `traductions`, `selecteur de langue` | languages, translations, language switcher |
| `composant`, `parametre`, `utiliser` | component, parameter, use |
