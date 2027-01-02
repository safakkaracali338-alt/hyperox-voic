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

function 
