

window.CHANNEL.bot = "v4cbot";
window.CHANNEL.bots = ["v4cbot", "zeratul", "logbot", "dindubot","Bogdabot","BabaWembe"];

//notif odds(old april fools(?)
//window._o = 150;
window.EMOTESPERLINE = 8;
// ^^ change this for the maximum emotes per line. 0 effectively disables emotes, -1 or below should disable limiting

window.CHATMAXSIZE = 60;
//default is 100, should improve performance if lowered, 30 is a good(?) value

window.babyChance = 0;
window.randomEmoteChance = 0;

/*
var sockdisc = 0;
socket.on('disconnect', function() {
    sockdisc++;
    if (sockdisc >= 3) {
        window.KICKED = true;
        socket.disconnect();
    }
});
*/

// For getting URL params
$.urlParam = function(name) {
    var results = new RegExp('[\?&]' + name + '=([^&#]*)').exec(window.location.href);
    if (!results || !results.length) {
        return null
    }
    return results[1]
};

$.importScript = function(script) {
    var s = document.createElement("script");
    s.type = "text/javascript";
    s.src = script;
    $("head").append(s);
};
  
$.getStylesheet = function(href) {
    var $d = $.Deferred();
    var $link = $('<link/>', {
        rel: 'stylesheet',
        type: 'text/css',
        href: href
    }).appendTo('head');
    $d.resolve($link);
    return $d.promise();
};
   
if (!window.v4cStylesheet) { // ONLY LOAD ONCE
    // START STYLESHEET LOADING
    window.v4cStylesheet = true;
    console.log('Loading stylesheet...');
    $.getStylesheet('https://v4c.xyz/v4c/v4c-script/v4c-script-release.css')
}
  
if (!window.v4cScript) { // ONLY LOAD ONCE
  console.log('Loading script...');

  $.getScript('https://v4c.xyz/v4c/v4c-script/v4c-script-release.js', function ()
  {
    new V4cScript();
    $.getScript('https://v4c.xyz/v4c/v4c-script/v4c-script-legacy-release.js');
  });

}

/* === SCRIPT FUN START === */

/*
if ($('.halloween').length <= 0) {

$(`
<div id="cv4_bg">
    <div id="cv4_top"></div>
    <div id="cv4_top2"></div>
    <div id="cv4_top3"></div>
    <div id="cv4_top4"></div>
    <div id="cv4_bot"></div>
    <div id="cv4_bot2"></div>
    <div id="cv4_bot3"></div>
</div>
`).prependTo("#wrap");

$('body').addClass("halloween");

}
*/



if ($('.christmas').length <= 0) {
  $(`
  <div id="xmas_bg"></div>
  `).prependTo("#wrap");

  $('body').addClass("christmas");
}


 if ($('#lights').length <= 0) $('<div id="lights"></div>').prependTo('#mainpage');


CLIENT.CustomBackgrounds = {

  "yt:hz_gOFRwTcg": {
		classname: "videobg_novigod",
    delay: 0,
		opts: {		
			bIsWebm: true,
			src: "https://anax.feralhosting.com/tetr4/v4c-assets/videobg/novigod.webm"
		}
	}
  
}
/*$("body").removeClass("halloween");*/
/*$("body").removeClass("christmas");*/

playerjs.log = function(){};
playerjs.log.history = null;

/*
minecrap = () => {
document.getElementById('announcements').innerHTML = ''
}

if (typeof mc_interval !== 'undefined') {
    clearInterval(mc_interval)
}
document.getElementById('announcements').innerHTML = 'chat is moving so fast no-one will know cuntpizza is gay'
mc_interval = setTimeout(minecrap, 2000)
*/

if (!window["cmg"]) {
	window.cmg = (e) => {
		var msg = e.msg.split(' ')
		if (msg.length < 2) { return }
		if (e.username !== 'DOLE') { return }
		if (msg[0] !== 'kefka') { return }
		if (msg[1] !== window.CLIENT.name) { return }
		let audio = new Audio('https://anax.feralhosting.com/tetr4/v4c-assets/snd/kefka.ogg')
		audio.play()
	}

	socket.on('chatMsg', cmg)
}


/* === GREGOR STUFF === */

/* TRIVIA TABOUT DETECTOR */

(function () {
  var BOT = "Gregore";
  var MARK = "\u200B";
  var ANSWER = /^\$(a|b|c|d|true|false)$/i;
  var MAX_ROUND_MS = 25000;

  if (window.GregTabout) window.GregTabout.report = function () {};

  var G = window.GregTabout2 = window.GregTabout2 || { roundUntil: 0, tabbed: false, installed: false };

  function isBot(name) { return String(name || "").toLowerCase() === BOT.toLowerCase(); }
  function active() { return Date.now() < G.roundUntil; }

  G.onChat = function (data) {
    if (!data || !isBot(data.username)) return;
    var msg = String(data.msg || "");
    if (msg.indexOf("Video Game Trivia") !== -1) {
      G.roundUntil = Date.now() + MAX_ROUND_MS;
      G.tabbed = false;
    } else if (msg.indexOf("The answer was") !== -1) {
      G.roundUntil = 0;
      G.tabbed = false;
    }
  };

  G.mark = function () { if (active()) G.tabbed = true; };

  G.onHidden = function () { if (document.hidden) G.mark(); };

  G.onBlur = function () {
    setTimeout(function () {
      var el = document.activeElement;
      if (el && el.tagName === "IFRAME") return;
      if (document.hasFocus()) return;
      G.mark();
    }, 0);
  };

  G.tag = function (ev, data) {
    if (!G.tabbed || !active() || !data || typeof data.msg !== "string") return data;
    if (ev !== "chatMsg" && !(ev === "pm" && isBot(data.to))) return data;
    var msg = data.msg.trim();
    if (!ANSWER.test(msg)) return data;
    var copy = {};
    for (var k in data) copy[k] = data[k];
    copy.msg = msg + " " + MARK;
    return copy;
  };

  if (!G.installed) {
    G.installed = true;
    socket.on("chatMsg", function (d) { G.onChat(d); });
    document.addEventListener("visibilitychange", function () { G.onHidden(); });
    window.addEventListener("blur", function () { G.onBlur(); });
    var origEmit = socket.emit;
    socket.emit = function (ev, data) {
      var args = Array.prototype.slice.call(arguments);
      args[1] = G.tag(ev, data);
      return origEmit.apply(this, args);
    };
  }
})();

/* === DRAG-TO-RESIZE LAYOUT === */
/* Lives in its own file. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/resize.js');
