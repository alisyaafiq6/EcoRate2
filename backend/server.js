import http from "node:http";

const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "Application/json; charset=utf-8"});
    res.end(JSON.stringify({ pesan: "halo dari backend EcoRate" }));
});

server.listen(3001, "127.0.0.1", () => {
    console.log("Backend menyala di http://127.0.0.1:3001");
});