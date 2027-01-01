const $ = id => document.getElementById(id);

const channels = [
  "Genel Ses",
  "Oyun Odası",
  "Müzik Odası",
  "Sohbet Odası",
  "Özel Oda"
];

let currentRoom = "Genel Ses";
let joined = false;
let micStream = null;
let camStream = null;
let screenStream = null;

function updateRoom() {
  $("title").textContent = "🔊 " + currentRoom;
  $("chatRoom").textContent = "# " + currentRoom;

  $("channels").innerHTML = "";

  channels.forEach(room => {
    const button = document.createElement("button");
    button.textContent = "🔊 " + room;
    button.style.display = "block";
    button.style.width = "100%";
    button.style.marginBottom = "8px";

    button.onclick = () => {
      if (joined) leaveRoom();
      currentRoom = room;
      updateRoom();
    };

    $("channels").appendChild(button);
  });
}

function addMessage(text) {
  const div = document.createElement("div");
  div.textContent = text;
  div.style.padding = "10px";
  $("messages").appendChild(div);
}

async function joinRoom() {
  joined = true;

  $("join").disabled = true;
  $("leave").disabled = false;
  $("mic").disabled = false;
  $("cam").disabled = false;
  $("screen").disabled = false;

  $("mode").textContent = currentRoom + " odasındasın";
  $("count").textContent = "1";
  $("connection").textContent = "Yerel önizleme";
}

function leaveRoom() {
  joined = false;

  [micStream, camStream, screenStream].forEach(stream => {
    if (stream) stream.getTracks().forEach(track => track.stop());
  });

  micStream = null;
  camStream = null;
  screenStream = null;

  $("join").disabled = false;
  $("leave").disabled = true;
  $("mic").disabled = true;
  $("cam").disabled = true;
  $("screen").disabled = true;

  $("mode").textContent = "Henüz odaya katılmadın";
  $("count").textContent = "0";
  $("tiles").innerHTML = "";
}

$("join").onclick = joinRoom;
$("leave").onclick = leaveRoom;

$("mic").onclick = async () => {
  try {
    if (!micStream) {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      $("mic").textContent = "🔇 Mikrofon Kapat";
    } else {
      micStream.getTracks().forEach(track => track.stop());
      micStream = null;
      $("mic").textContent = "🎤 Mikrofon Aç";
    }
  } catch (err) {
    alert("Mikrofon açılamadı: " + err.message);
  }
};

$("cam").onclick = async () => {
  try {
    if (!camStream) {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: true
      });

      const video = document.createElement("video");
      video.id = "localCamera";
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = camStream;
      video.style.width = "250px";

      $("tiles").appendChild(video);
      $("cam").textContent = "📷 Kamera Kapat";
    } else {
      camStream.getTracks().forEach(track => track.stop());
      camStream = null;
      $("localCamera")?.remove();
      $("cam").textContent = "📷 Kamera Aç";
    }
  } catch (err) {
    alert("Kamera açılamadı: " + err.message);
  }
};

$("screen").onclick = async () => {
  try {
    if (!screenStream) {
      screenStream =
        await navigator.mediaDevices.getDisplayMedia({
          video: true
        });

      const video = document.createElement("video");
      video.id = "localScreen";
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = screenStream;
      video.style.width = "300px";

      $("tiles").appendChild(video);
      $("screen").textContent = "🖥️ Paylaşımı Durdur";
    } else {
      screenStream.getTracks().forEach(track => track.stop());
      screenStream = null;
      $("localScreen")?.remove();
      $("screen").textContent = "🖥️ Ekran Paylaş";
    }
  } catch (err) {
    alert("Ekran paylaşımı açılamadı: " + err.message);
  }
};

$("chatForm").onsubmit = event => {
  event.preventDefault();

  const input = $("message");
  const text = input.value.trim();

  if (!text) return;

  addMessage($("name").value + ": " + text);
  input.value = "";
};

$("save").onclick = () => {
  $("connection").textContent = "İsim kaydedildi";
};

document.querySelectorAll("#emojis button").forEach(button => {
  button.onclick = () => {
    $("message").value += button.textContent;
  };
});

updateRoom();
