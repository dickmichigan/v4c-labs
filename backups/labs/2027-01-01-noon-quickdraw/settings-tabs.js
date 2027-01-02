/*
 * Makes the v4c script's "Audio & Misc Settings" and "Hide Options" tabs in Client Settings, and takes
 * their shortcuts out of the Settings menu. It is part of Cleaner Menus (cleaner-menus.js). Turning
 * that off brings the shortcuts and their popups back.
 *
 * The settings themselves are the v4c script's own, moved from its popups and back. What is in Audio &
 * Misc works right away, as before. Hide Options is saved by the window's Save button, and closing the
 * window any other way puts the boxes back.
 *
 * "Hide playlist buttons by default" in Playback and "Show Playlist Mod Buttons" in Hide Options are
 * the same option for moderators (playlist-buttons.js). Now that one window has both, ticking either
 * one changes the other, so they can't disagree when they are saved.
 *
 * To remove this, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomSettingsTabs || !window.saveUserOptions) return;
  window.RoomSettingsTabs = true;

  var MODERATOR = 2;
  var win = $("#useroptions");
  var active = false; // whether the settings are in the tabs now
  var shortcuts;

  function wanted() { return !document.documentElement.classList.contains("v4c-old-menus"); }

  /* --- The tabs --- */

  function makeTab(id, label, after) {
    var tab = $("<li>").append($('<a data-toggle="tab">').attr("href", "#" + id).text(label));
    tab.insertAfter(win.find('.nav-tabs a[href="#' + after + '"]').parent());
    var pane = $('<div class="tab-pane">').attr("id", id).append($("<h4>").text(label));
    pane.insertAfter("#" + after);
    return { tab: tab, pane: pane };
  }
  var misc = makeTab("v4c-us-misc", "Audio & Misc Settings", "us-chat");
  var hide = makeTab("v4c-us-hide", "Hide Options", "v4c-us-misc");
  var tabs = misc.tab.add(hide.tab).hide();

  var panels = $("<div>").appendTo(misc.pane);
  misc.pane.append('<p class="text-info">Changes here are saved automatically.</p>');

  var list = $("<div>").appendTo(hide.pane);
  $('<button type="button" class="btn btn-sm btn-warning">Reset Hide Options</button>').on("click", function () {
    CLIENT.displayOptsFns.reset(); // asks first, and saves
    $("#us-playlistbuttons").prop("checked", USEROPTS.qbtn_hide);
  }).appendTo(hide.pane);

  /* --- Moving the settings --- */

  // The v4c script keeps these in #customSettingsStaging while its popup is closed
  function collectMisc() {
    $("#customSettingsStaging .customSettings").each(function () {
      $('<div class="panel panel-primary">').append(
        $('<div class="panel-heading">').text($(this).data("title")),
        $('<div class="panel-body">').append(this)
      ).appendTo(panels);
    });
  }

  function update() {
    if (!shortcuts || active === wanted()) return;
    active = !active;
    shortcuts.toggle(!active);
    tabs.toggle(active);
    if (active) {
      collectMisc();
      list.append($("#displayOptsModalWrap").contents().not(".modal-footer"));
    } else {
      panels.find(".customSettings").appendTo("#customSettingsStaging");
      panels.empty();
      $("#displayOptsModalWrap").prepend(list.contents());
    }
  }
  document.addEventListener("v4c-menus-option", update);

  var tries = 0;
  (function wait() { // for the v4c script
    var links = $("#showMiscOptsmodal, #showdisplayOptsmodal");
    if (links.length === 2 && window.CLIENT.displayOptsFns) {
      shortcuts = links.parent();
      // Its labels point at boxes that don't exist, so clicking the words did nothing
      $("#displayOptsModalWrap label").each(function () { $(this).attr("for", $(this).find("input").attr("id")); });
      update();
    } else if (++tries < 1200) { // 5 minutes, for slow phones
      setTimeout(wait, 250);
    }
  })();

  /* --- Opening, saving and closing the window --- */

  // The v4c script also saves the boxes when the page closes, so unsaved ones can't stay ticked
  function showSaved() {
    if (!active) return;
    CLIENT.displayOptsFns.updateModal();
    $("#disopt-buttons-modbtns").prop("disabled", CLIENT.rank < MODERATOR);
  }
  win.on("show.bs.modal hidden.bs.modal", function (e) {
    if (e.target !== this) return;
    if (active) collectMisc(); // any that were added since
    showSaved();
  });

  win.on("change", "#us-playlistbuttons, #disopt-buttons-modbtns", function () {
    if (!active || CLIENT.rank < MODERATOR) return;
    $(this.id === "us-playlistbuttons" ? "#disopt-buttons-modbtns" : "#us-playlistbuttons").prop("checked", !this.checked);
  });

  var siteSave = window.saveUserOptions;
  window.saveUserOptions = function () {
    siteSave.apply(this, arguments);
    if (active) CLIENT.displayOptsFns.save();
  };
})();
