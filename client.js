// HYPEROX VOICE 9.3.0
// public/client.js

const socket = io();

let username = "";
let currentChannel = "genel-sohbet";
let currentVoice = null;
let isMuted = false;
let localStream = null;
let screenStream = null;

let textChannels = [];
let voiceChannels = [];
let voiceUsers = {};

const peers = new Map();
const pendingCandidates = new Map();

const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" }
  ]
};

const $ = (id) => document.getElementById(id);

const loginModal = $("login-modal");
const roomModal = $("room-modal");
const messagesBox = $("messages-box");
const messageInput = $("message-input");
const screenStage = $("screen-stage");
const screenBtn = $("screen-share-btn");

let loggedIn = false;

function notify(message) {
  alert(message);
}

function clearElement(element) {
  element.replaceChildren();
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

// GIRIS

function enterApp() {
  username = $("username-input").value.trim().slice(0, 24);

  if (!username) {
    username = "Misafir_" + Math.floor(Math.random() * 9000);
  }

  loggedIn = true;

  $("display-username").textContent = username;
  $("user-avatar").textContent = username[0].toUpperCase();

  loginModal.classList.add("hidden");

  socket.emit("join-app", {
    username,
    channel: currentChannel
  });
}

$("enter-btn").addEventListener("click", enterApp);

$("username-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") enterApp();
});

// ODA OLUSTURMA

function openRoomModal() {
  roomModal.classList.remove("hidden");
  $("room-name-input").focus();
}

$("open-room-modal-btn").addEventListener("click", openRoomModal);
$("header-add-room").addEventListener("click", openRoomModal);

$("cancel-room-btn").addEventListener("click", () => {
  roomModal.classList.add("hidden");
});

$("create-room-btn").addEventListener("click", () => {
  const name = $("room-name-input").value.trim();
  const type = $("room-type-select").value;

  if (!name) {
    notify("Oda adı yazmalısın.");
    return;
  }

  socket.emit("create-room", { name, type });

  $("room-name-input").value = "";
  roomModal.classList.add("hidden");
});

// KANALLAR

function renderChannels() {
  const textList = $("text-channels-list");
  const voiceList = $("voice-channels-list");

  clearElement(textList);
  clearElement(voiceList);

  textChannels.forEach((channel) => {
    const button = makeElement(
      "button",
      "channel-item",
      "# " + channel
    );

    button.type = "button";

    if (channel === currentChannel) {
      button.classList.add("active");
    }

    button.addEventListener("click", () => {
      if (channel === currentChannel) return;

      currentChannel = channel;

      $("current-channel-title").textContent = channel;
      messageInput.placeholder = "#" + channel + " kanalına mesaj yaz";

      clearElement(messagesBox);
      renderChannels();

      socket.emit("switch-channel", channel);
    });

    textList.appendChild(button);
  });

  voiceChannels.forEach((room) => {
    const button = makeElement(
      "button",
      "voice-item",
      "🔊 " + room
    );

    button.type = "button";

    button.addEventListener("click", () => {
      joinVoiceRoom(room);
    });

    voiceList.appendChild(button);

    const members = makeElement("div", "voice-members");

    members.dataset.room = room;
    voiceList.appendChild(members);
  });

  renderVoiceUsers();
}

// MESAJLAR

function appendMessage(message) {
  const row = makeElement("div", "msg-row");
  const meta = makeElement("div", "msg-meta");

  const author = makeElement(
    "strong",
    "",
    String(message.user || "Misafir")
  );

  const time = makeElement(
    "span",
    "",
    String(message.time || "")
  );

  const text = makeElement(
    "div",
    "msg-text",
    String(message.text || "")
  );

  meta.append(author, time);
  row.append(meta, text);

  messagesBox.appendChild(row);
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

function renderMessages(messages) {
  clearElement(messagesBox);

  if (!Array.isArray(messages)) return;

  messages.forEach(appendMessage);
}

$("message-form").addEventListener("submit", (event) => {
  event.preventDefault();

  if (!loggedIn || !socket.connected) {
    notify("Önce sunucuya bağlanmalısın.");
    return;
  }

  const text = messageInput.value.trim();

  if (!text) return;

  socket.emit("send-message", {
    channel: currentChannel,
    text: text.slice(0, 2000)
  });

  messageInput.value = "";
});

// SUNUCU OLAYLARI

socket.on("connect", () => {
  if (loggedIn) {
    socket.emit("join-app", {
      username,
      channel: currentChannel
    });
  }
});

socket.on("disconnect", () => {
  closeAllPeers();
  currentVoice = null;
  $("voice-status-bar").classList.add("hidden");
  stopScreenShare();
});

socket.on("init-state", (data) => {
  textChannels = data.textChannels || [];
  voiceChannels = data.voiceChannels || [];
  voiceUsers = data.voiceUsers || {};

  currentChannel = data.activeChannel || "genel-sohbet";

  $("current-channel-title").textContent = currentChannel;

  renderChannels();
  renderMessages(data.history || []);
});

socket.on("rooms-updated", (data) => {
  textChannels = data.textChannels || [];
  voiceChannels = data.voiceChannels || [];
  voiceUsers = data.voiceUsers || {};

  renderChannels();
});

socket.on("channel-history", renderMessages);

socket.on("new-message", ({ channel, msg }) => {
  if (channel === currentChannel) {
    appendMessage(msg);
  }
});

// SES KANALLARI

async function getMicrophone() {
  if (localStream && localStream.active) {
    return localStream;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Mikrofon bu bağlantıda kullanılamıyor.");
  }

  localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: false
  });

  localStream.getAudioTracks().forEach((track) => {
    track.enabled = !isMuted;
  });

  return localStream;
}

async function joinVoiceRoom(room) {
  if (!loggedIn) {
    notify("Önce giriş yapmalısın.");
    return;
  }

  if (currentVoice === room) return;

  try {
    await getMicrophone();

    if (currentVoice) {
      leaveVoiceRoom();
      await getMicrophone();
    }

    currentVoice = room;

    $("voice-status-bar").classList.remove("hidden");
    $("active-voice-name").textContent = room;

    socket.emit("join-voice", room);

  } catch (error) {
    notify("Mikrofon açılamadı: " + error.message);
  }
}

function closeAllPeers() {
  for (const peerId of peers.keys()) {
    removePeer(peerId);
  }
}

function leaveVoiceRoom() {
  stopScreenShare();

  closeAllPeers();

  currentVoice = null;

  $("voice-status-bar").classList.add("hidden");

  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
  }

  socket.emit("leave-voice");
}

$("disconnect-voice-btn").addEventListener(
  "click",
  leaveVoiceRoom
);

// MIKROFON

$("mute-btn").addEventListener("click", () => {
  isMuted = !isMuted;

  const button = $("mute-btn");

  button.textContent = isMuted ? "🔇" : "🎙️";
  button.classList.toggle("muted", isMuted);

  if (localStream) {
    localStream.getAudioTracks().forEach((track) => {
      track.enabled = !isMuted;
    });
  }

  if (currentVoice) {
    socket.emit("toggle-mute", isMuted);
  }
});

// SES ODASINDAKI KISILER

function renderVoiceUsers() {
  const sidebar = $("online-members-list");
  clearElement(sidebar);

  document.querySelectorAll(".voice-members").forEach((box) => {
    clearElement(box);

    const users = voiceUsers[box.dataset.room] || {};

    Object.values(users).forEach((user) => {
      const label =
        "🟢 " + user.username +
        (user.muted ? " 🔇" : " 🎙️") +
        (user.sharing ? " 🔴 CANLI" : "");

      box.appendChild(
        makeElement("div", "voice-member-tag", label)
      );

      sidebar.appendChild(
        makeElement(
          "div",
          "member-card",
          "🎧 " + user.username + " • " + box.dataset.room
        )
      );
    });
  });
}

socket.on("voice-update", (users) => {
  voiceUsers = users || {};
  renderVoiceUsers();
});

// WEBRTC SES VE EKRAN

function sendSignal(peerId, signal) {
  socket.emit("webrtc-signal", {
    targetId: peerId,
    signal
  });
}

function removePeer(peerId) {
  const pc = peers.get(peerId);

  if (pc) {
    pc.close();
    peers.delete(peerId);
  }

  pendingCandidates.delete(peerId);

  document.getElementById("audio-" + peerId)?.remove();
  document.getElementById("tile-" + peerId)?.remove();

  updateScreenStage();
}

function updateScreenStage() {
  screenStage.classList.toggle(
    "hidden",
    screenStage.children.length === 0
  );
}

function attachVideoTile(id, stream, label, muted = false) {
  let tile = document.getElementById("tile-" + id);

  if (!tile) {
    tile = makeElement("div", "screen-card");
    tile.id = "tile-" + id;

    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;

    const caption = makeElement("div", "screen-label", label);

    tile.append(video, caption);
    screenStage.appendChild(tile);
  }

  const video = tile.querySelector("video");

  video.srcObject = stream;
  video.muted = muted;
  video.play().catch(() => {});

  updateScreenStage();
}

function attachRemoteAudio(peerId, stream) {
  let audio = document.getElementById("audio-" + peerId);

  if (!audio) {
    audio = document.createElement("audio");
    audio.id = "audio-" + peerId;
    audio.autoplay = true;
    audio.playsInline = true;

    $("remote-audios").appendChild(audio);
  }

  audio.srcObject = stream;
  audio.play().catch(() => {});
}

function createPeer(peerId) {
  if (peers.has(peerId)) {
    return peers.get(peerId);
  }

  const pc = new RTCPeerConnection(rtcConfig);

  peers.set(peerId, pc);

  if (localStream) {
    localStream.getAudioTracks().forEach((track) => {
      pc.addTrack(track, localStream);
    });
  }

  if (screenStream) {
    screenStream.getVideoTracks().forEach((track) => {
      pc.addTrack(track, screenStream);
    });
  }

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      sendSignal(peerId, {
        candidate: event.candidate.toJSON()
      });
    }
  };

  pc.ontrack = (event) => {
    const stream = event.streams[0] ||
      new MediaStream([event.track]);

    if (event.track.kind === "audio") {
      attachRemoteAudio(peerId, stream);
    } else {
      attachVideoTile(peerId, stream, "Ekran Yayını");
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") {
      console.warn("WebRTC bağlantısı başarısız:", peerId);
    }
  };

  return pc;
}

async function sendOffer(peerId) {
  const pc = createPeer(peerId);

  const offer = await pc.createOffer();

  await pc.setLocalDescription(offer);

  sendSignal(peerId, {
    sdp: pc.localDescription
  });
}

async function flushCandidates(peerId, pc) {
  const candidates = pendingCandidates.get(peerId) || [];

  pendingCandidates.delete(peerId);

  for (const candidate of candidates) {
    await pc.addIceCandidate(candidate);
  }
}

socket.on("webrtc-peer-joined", async ({ peerId, voiceRoom }) => {
  if (!currentVoice || currentVoice !== voiceRoom) return;
  if (peerId === socket.id) return;

  try {
    await sendOffer(peerId);
  } catch (error) {
    console.error("WebRTC teklif hatası:", error);
  }
});

socket.on("webrtc-signal", async ({ fromId, signal }) => {
  if (!currentVoice || !signal) return;

  try {
    const pc = createPeer(fromId);

    if (signal.sdp) {
      await pc.setRemoteDescription(signal.sdp);
      await flushCandidates(fromId, pc);

      if (signal.sdp.type === "offer") {
        const answer = await pc.createAnswer();

        await pc.setLocalDescription(answer);

        sendSignal(fromId, {
          sdp: pc.localDescription
        });
      }
    }

    if (signal.candidate) {
      if (pc.remoteDescription) {
        await pc.addIceCandidate(signal.candidate);
      } else {
        const queue = pendingCandidates.get(fromId) || [];
        queue.push(signal.candidate);
        pendingCandidates.set(fromId, queue);
      }
    }
  } catch (error) {
    console.error("WebRTC sinyal hatası:", error);
  }
});

socket.on("webrtc-peer-left", ({ peerId }) => {
  removePeer(peerId);
});

// EKRAN PAYLASIMI

screenBtn.addEventListener("click", async () => {
  if (!currentVoice) {
    notify("Önce ses kanalına katıl.");
    return;
  }

  if (screenStream) {
    stopScreenShare();
    return;
  }

  try {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error("Ekran paylaşımı desteklenmiyor.");
    }

    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false
    });

    screenStream = stream;

    screenBtn.classList.add("sharing-on");

    attachVideoTile(
      "local-screen",
      stream,
      "Senin Ekranın",
      true
    );

    socket.emit("toggle-screen", true);

    const track = stream.getVideoTracks()[0];

    for (const [peerId, pc] of peers) {
      pc.addTrack(track, stream);

      try {
        await sendOffer(peerId);
      } catch (error) {
        console.error("Ekran gönderme hatası:", error);
      }
    }

    track.addEventListener("ended", stopScreenShare, {
      once: true
    });

  } catch (error) {
    notify("Ekran paylaşımı açılamadı: " + error.message);
  }
});

function stopScreenShare() {
  if (!screenStream) return;

  const oldStream = screenStream;
  screenStream = null;

  for (const [peerId, pc] of peers) {
    const senders = pc.getSenders();

    senders.forEach((sender) => {
      if (
        sender.track &&
        oldStream.getTracks().includes(sender.track)
      ) {
        pc.removeTrack(sender);
      }
    });

    sendOffer(peerId).catch(console.error);
  }

  oldStream.getTracks().forEach((track) => track.stop());

  screenBtn.classList.remove("sharing-on");

  document.getElementById("tile-local-screen")?.remove();

  updateScreenStage();

  if (currentVoice) {
    socket.emit("toggle-screen", false);
  }
}
