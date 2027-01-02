/*
 * Patch Notes, the top button in the labs menu (labs-menu.js), and the popup that it opens. While an
 * update is ready, Refresh and Update (update.js) takes its place.
 *
 * NOTES is plain text that is written by hand. It lists only what has been pushed to v4c's ?labs, in
 * the test room too, so changes that are only in the test room stay out. Each push is one update,
 * except that a push with nothing worth a note gets no number. The numbers start again every day, and
 * the days are the owner's, in Los Angeles. README.md says how to add an update.
 *
 * The notes are for viewers: short, with related changes on one line, and without minor corrections.
 *
 * The styles are in the PATCH NOTES section of room.css. To remove this, delete that section and the
 * line in room.js that loads this file.
 */
(function () {
  if (window.RoomPatchNotes) return;
  window.RoomPatchNotes = true;

  // Oldest first, so new ones go at the end. The popup shows the newest first and adds the numbers.
  var NOTES = [
    { date: "12/27", updates: [
      [
        "Launched v4c labs",
        "Added the Pregorian theme, and theme cards in Options",
        "Added an Info button for the rules and links bar",
        "Added drag to resize for the video, chat and user list",
        "Made cinema mode hide the top bar, with a ticket to leave",
        "Added user boxes with picture, bio and options",
        "Shrank chat times to clocks that open on click",
        "Made long titles scroll on hover",
        "Added bells that ping you when a video plays",
        "Made a second click on Skip Vid take back your vote",
        "Sorted AFK users to the bottom of the user list",
        "Added an x to chat notices, and made poll notices clickable",
        "Added Annoying Alerts for new polls",
        "Made the poll sound play for new polls it used to miss",
        "Added the Christmas Theme option",
        "Added tab autocomplete for names and emotes",
        "Rebuilt the phone layout, with the video on top",
        "Kept the video and chat in view while typing on phones",
        "Added autoplay on phones",
        "Added Tab and Send buttons on phones",
        "Added an emote box and add video box on phones",
        "Let phones share videos straight to the room",
        "Kept phones connected for 3 minutes in the background",
        "Hid the links of long raw videos, and made them expire",
        "Cut down on memory use and chat slowdown"
      ],
      ["Added an option to turn off tab autocomplete"],
      ["Added the labs button, with its own options menu"],
      ["Stopped hiding and expiring raw video links"],
      [
        "Added Hide Connection Interruptions",
        "Added Connection Details",
        "Made join and leave notices clear with a tap on phones"
      ],
      ["Added holding Tab to complete a word"],
      ["Added double-clicking an emote in chat to type it"],
      ["Added tapping a name in chat to type it on phones"],
      ["Hid avatars with broken links"],
      ["Added resending or editing your last message on phones"],
      ["Let moderators add age-restricted and blocked YouTube videos"],
      [
        "Added tapping and swiping in the autocomplete list",
        "Added double tapping Tab to complete a word"
      ],
      ["Added Chat Text Size Buttons"],
      ["Added Freep Mode"],
      ["Added the suggestion box"]
    ] },
    { date: "12/28", updates: [
      [
        "Added 'Compact Control Bar' option to consolidate buttons.",
        "Added live notifications for new updates, with patch notes."
      ],
      [
        "Added Cozy Mode, a moon button in cinema mode that dims the chat.",
        "Cleaned up cinema mode, with darker quick options that fade away and a hidden scrollbar.",
        "Made new polls start with 5 options, and open in view on phones."
      ],
      [
        "Added Russia to the regions where blocked YouTube videos get reuploaded.",
        "Fixed White Chat showing black text with white outlines on a dark chat box.",
        "Made Enter send your message right away while the autocomplete list is open."
      ]
    ] },
    { date: "12/29", updates: [
      [
        "Fixed an issue with 'Hide playlist buttons by default' toggle not working for some users.",
        "Made autocomplete, chat and user boxes faster.",
        "Made Tab show the next match as soon as you press it.",
        "Removed double-tapping Tab to complete a word. Holding Tab still does it."
      ],
      [
        "Added 'Handsome Playlist' option, on by default: a cleaner playlist with some nifty little QOL features.",
        "Click a name in the playlist to highlight all of their videos, with their video count and total time.",
        "Click a video's number and type a new one to move it there. On phones, hold the number.",
        "Made dragging videos smoother, with a green line showing where it will land and the time until it plays."
      ],
      [
        "Fixed some weirdness with adding age/region locked videos to the playlist.",
        "Fixed phantom videos appearing in playlist count."
      ],
      [
        "Moderators can double-click /bumppls in chat to bump whoever posted it.",
        "On phones, pressing the keyboard's send key twice with nothing typed sends your last message again."
      ],
      [
        "Simplified the new tab autocomplete and made it less clunky.",
        "On desktop, an arrow in the user info box docks it in the user list.",
        "Hovering over a message in chat highlights all of that person's messages.",
        "Fixed polls and the scratch pad stretching too wide."
      ]
    ] },
    { date: "12/30", updates: [
      ["Added tentative support for Twitter, TikTok, Bluesky and Instagram videos (moderators only for now until I can measure the server costs)."]
    ] },
    { date: "12/31", updates: [
      [
        "Fixed $spreaduser spamming walls of purple text in chat.",
        "Started cleaning up the room's billion settings menus with the 'Cleaner Menus' option. This is a work in progress and will change over time along with other updates. For now, the Audio and Hide menus have been consolidated into Client Settings as their own tabs."
      ],
      [
        "Updated polls with the 'Betterer Polls' option. Making polls with images should be easier and everything should look a little tidier. Poll history now saves between refreshes."
      ],
      [
        "Added the $drink command.",
        "Added the 'Claim Flair' system. Claimed videos show their top emote and who claimed them next to the title, with scores and ranks on hover."
      ],
      [
        "Autocomplete now suggests whoever chatted most recently first, and AFK people last.",
        "Added a refresh button under chat that lets you reconnect to the room without interrupting the video."
      ]
    ] },
    { date: "1/1", updates: [
      [
        "On desktop, the playlist now stretches to the height of the page, with - 10, + 10 and Reset buttons under it to change its size. Part of 'Handsome Playlist'.",
        "The Info button is now a dropdown with the rules, Discord and Steam links, and the second bar is gone. Part of 'Cleaner Menus'.",
        "Polls can now stretch wider on desktop.",
        "Fixed names, times and bells bunching up beside the titles in the playlist on older browsers.",
        "Added the $defuse command: get out of an emote trap by giving up 3 IQ points.",
        "Added the $help command, short for $gregorehelp: Gregore PMs you a list of all his commands."
      ],
      [
        "Redubbed the new user info box as a toggleable 'Smart User Info' option, so people who don't want to be smart can go back to the old floating user boxes."
      ],
      [
        "Added $smoke command to Gregore, so you can smoke digital weed with your homies.",
        "Fixed old private message windows coming back when you join, lit up as if they had new messages."
      ],
      [
        "Fixed movement tech exploit in $highnoon that allowed you to double click the emote to quickdraw."
      ],
      [
        "Fixed emote spam slowing down the page and holding up the next video.",
        "Fixed the mention sound going off after a refresh because of an old message with your name in it."
      ]
    ] }
  ];

  var LINE = "\n\n" + new Array(31).join("-") + "\n\n";

  function name(day, i) { return day.date + "." + (i + 1); }

  function write() {
    return NOTES.map(function (day) {
      return day.date + "\n\n" + day.updates.map(function (changes, i) {
        return "\t" + name(day, i) + "\n" + changes.map(function (change) {
          return "\t\t- " + change;
        }).join("\n");
      }).reverse().join("\n\n");
    }).reverse().join(LINE);
  }

  function open() {
    var popup = $("#v4c-patch-notes");
    if (!popup.length) {
      popup = $('<div class="modal fade" id="v4c-patch-notes" tabindex="-1" role="dialog" aria-label="Patch Notes">' +
        '<div class="modal-dialog"><div class="modal-content"><div class="modal-header">' +
        '<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button>' +
        '<h4>Patch Notes</h4></div><div class="modal-body">' +
        '<textarea class="form-control" readonly spellcheck="false" aria-label="Patch notes"></textarea>' +
        '</div></div></div></div>').appendTo("body");
      popup.find("textarea").val(write());
    }
    popup.modal("show");
  }

  var latest = NOTES[NOTES.length - 1];
  var item = $('<li class="v4c-patch-notes"><a href="#" role="menuitem"><i class="fa fa-file-text-o"></i></a></li>');
  item.find("a").append(document.createTextNode("\u00A0Patch Notes - " + name(latest, latest.updates.length - 1)));
  item.on("click", function (e) {
    e.preventDefault(); // the click also closes the menu
    open();
  });

  // The menu's own file can load after this one
  var tries = 0;
  (function place() {
    var list = $("#v4c-labs > .dropdown-menu");
    if (list.length) item.prependTo(list);
    else if (++tries < 240) setTimeout(place, 250);
  })();
})();
