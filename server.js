 // HYPEROX VOICE 9.3.0
// server.js

const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 10000;
const DATA_FILE = path.join(__dirname, "data.json");

const defaultData = {
  textChannels: [
    "genel-sohbet",
    "duyurular",
    "oyun-odasi"
  ],
  voiceChannels: [
    "Sesli Sohbet 1",
    "Oyun Sesli"
  ],
  messages: {
    "genel-sohbet": [],
    "duyurular": [],
    "oyun-odasi": []
  }
};

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = JSON.parse(
        fs.readFileSync(DATA_FILE, "utf8")
      );

      if (
        Array.isArray(data.textChannels) &&
        Array.isArray(data.voiceChannels) &&
        data.messages &&
        typeof data.messages === "object"
      ) {
        return data;
      }
    }
  } catch (error) {
    console.error("Veri okuma hatası:", error);
  }

  return defaultData;
}

const store = loadData();
const voiceUsers = {};

store.voiceChannels.forEach((room) => {
  voiceUsers[room] = {};
});

function saveData() {
  try {
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify(store, null, 2),
      "utf8"
    );
  } catch (error) {
    console.error("Veri kaydetme hatası:", error);
  }
}

app.use(
  express.static(path.join(__dirname, "public"))
);

app.get("/", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

function getVoiceRoom(socketId) {
  for (const room of Object.keys(voiceUsers)) {
    if (voiceUsers[room][socketId]) {
      return room;
    }
  }

  return null;
}

function removeFromVoice(socket) {
  const oldRoom = getVoiceRoom(socket.id);

  if (!oldRoom) return;

  delete voiceUsers[oldRoom][socket.id];

  socket.leave("voice:" + oldRoom);

  io.to("voice:" + oldRoom).emit(
    "webrtc-peer-left",
    { peerId: socket.id }
  );

  io.emit("voice-update", voiceUsers);
}

io.on("connection", (socket) => {
  console.log("Kullanıcı bağlandı:", socket.id);

  socket.on("join-app", (data = {}) => {
    const username = String(
      data.username || "Misafir"
    ).trim().slice(0, 24);

    socket.data.username = username || "Misafir";

    const requestedChannel = String(
      data.channel || ""
    );

    const activeChannel =
      store.textChannels.includes(requestedChannel)
        ? requestedChannel
        : store.textChannels[0];

    if (socket.data.textChannel) {
      socket.leave(
        "text:" + socket.data.textChannel
      );
    }

    socket.join("text:" + activeChannel);
    socket.data.textChannel = activeChannel;

    socket.emit("init-state", {
      textChannels: store.textChannels,
      voiceChannels: store.voiceChannels,
      activeChannel,
      history: store.messages[activeChannel] || [],
      voiceUsers
    });
  });

  // YENI ODA OLUSTUR

  socket.on("create-room", (data = {}) => {
    if (!socket.data.username) return;

    const name = String(data.name || "")
      .trim()
      .slice(0, 24);

    if (!name) return;

    if (data.type === "voice") {
      if (store.voiceChannels.includes(name)) return;

      store.voiceChannels.push(name);
      voiceUsers[name] = {};
    } else {
      const slug = name
        .toLocaleLowerCase("tr-TR")
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-")
        .slice(0, 24);

      if (!slug) return;
      if (store.textChannels.includes(slug)) return;

      store.textChannels.push(slug);
      store.messages[slug] = [];
    }

    saveData();

    io.emit("rooms-updated", {
      textChannels: store.textChannels,
      voiceChannels: store.voiceChannels,
      voiceUsers
    });
  });

  // METIN KANALI DEGISTIR

  socket.on("switch-channel", (channel) => {
    if (!socket.data.username) return;

    if (!store.textChannels.includes(channel)) {
      return;
    }

    if (socket.data.textChannel) {
      socket.leave(
        "text:" + socket.data.textChannel
      );
    }

    socket.join("text:" + channel);
    socket.data.textChannel = channel;

    socket.emit(
      "channel-history",
      store.messages[channel] || []
    );
  });

  // MESAJ GONDER

  socket.on("send-message", (data = {}) => {
    if (!socket.data.username) return;

    const channel = String(data.channel || "");
    const text = String(data.text || "")
      .trim()
      .slice(0, 2000);

    if (!text) return;

    if (!store.textChannels.includes(channel)) {
      return;
    }

    if (socket.data.textChannel !== channel) {
      return;
    }

    const message = {
      id:
        Date.now().toString(36) +
        Math.random().toString(36).slice(2),
      user: socket.data.username,
      text,
      time: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit"
      })
    };

    if (!store.messages[channel]) {
      store.messages[channel] = [];
    }

    store.messages[channel].push(message);

    if (store.messages[channel].length > 200) {
      store.messages[channel].shift();
    }

    saveData();

    io.to("text:" + channel).emit("new-message", {
      channel,
      msg: message
    });
  });

  // SES ODASINA KATIL

  socket.on("join-voice", (room) => {
    if (!socket.data.username) return;

    if (!store.voiceChannels.includes(room)) {
      return;
    }

    removeFromVoice(socket);

    const existingPeers = Object.keys(
      voiceUsers[room]
    );

    socket.join("voice:" + room);

    voiceUsers[room][socket.id] = {
      id: socket.id,
      username: socket.data.username,
      muted: false,
      sharing: false
    };

    io.emit("voice-update", voiceUsers);

    // Yeni katılan kullanıcıya, odadaki
    // mevcut kullanıcılar teklif gönderir.
    existingPeers.forEach((peerId) => {
      io.to(peerId).emit("webrtc-peer-joined", {
        peerId: socket.id,
        voiceRoom: room
      });
    });
  });

  // SES ODASINDAN CIK

  socket.on("leave-voice", () => {
    removeFromVoice(socket);
  });

  // MIKROFON DURUMU

  socket.on("toggle-mute", (muted) => {
    const room = getVoiceRoom(socket.id);

    if (!room) return;

    voiceUsers[room][socket.id].muted =
      Boolean(muted);

    io.emit("voice-update", voiceUsers);
  });

  // EKRAN PAYLASIM DURUMU

  socket.on("toggle-screen", (sharing) => {
    const room = getVoiceRoom(socket.id);

    if (!room) return;

    voiceUsers[room][socket.id].sharing =
      Boolean(sharing);

    io.emit("voice-update", voiceUsers);
  });

  // WEBRTC SINYALLEŞME

  socket.on("webrtc-signal", (data = {}) => {
    const targetId = String(data.targetId || "");

    const senderRoom = getVoiceRoom(socket.id);
    const targetRoom = getVoiceRoom(targetId);

    if (!senderRoom || senderRoom !== targetRoom) {
      return;
    }

    if (!data.signal || typeof data.signal !== "object") {
      return;
    }

    io.to(targetId).emit("webrtc-signal", {
      fromId: socket.id,
      signal: data.signal
    });
  });

  // BAGLANTI KESILDI

  socket.on("disconnect", () => {
    removeFromVoice(socket);

    console.log("Kullanıcı ayrıldı:", socket.id);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    "HYPEROX VOICE 9.3.0 çalışıyor. Port: " + PORT
  );
});
