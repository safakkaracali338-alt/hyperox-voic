 
const http = require("http");
const fs = require("fs");
const path = require("path");

const files = {
  "/": ["index.html", "text/html"],
  "/index.html": ["index.html", "text/html"],
  "/style.css": ["style.css", "text/css"],
  "/client.js": ["client.js", "application/javascript"]
};

const server = http.createServer((req, res) => {
  const file = files[req.url];

  if (!file) {
    res.writeHead(404);
    return res.end("Sayfa bulunamadi");
  }

  fs.readFile(path.join(__dirname, file[0]), (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end("Dosya bulunamadi");
    }

    res.writeHead(200, {
      "Content-Type": file[1] + "; charset=utf-8"
    });

    res.end(data);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("HYPEROX VOICE calisiyor: " + PORT);
});
