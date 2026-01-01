// 依赖：ws（WebSocket 库）
const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// 创建 HTTP 服务器（同时提供静态文件和 WebSocket 服务）
const server = http.createServer((req, res) => {
    // 静态文件服务（前端页面）
    const filePath = req.url === '/' ? '/index.html' : req.url;
    const fullPath = path.join(__dirname, filePath);

    // 读取文件并返回
    fs.readFile(fullPath, (err, data) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('404 Not Found');
            return;
        }

        // 设置 Content-Type
        const ext = path.extname(fullPath);
        const contentType = {
            '.html': 'text/html',
            '.css': 'text/css',
            '.js': 'text/javascript',
            '.json': 'application/json',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.gif': 'image/gif',
        }[ext] || 'text/plain';

        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
    });
});

// 创建 WebSocket 服务器
const wss = new WebSocket.Server({ server });

// 存储所有连接的客户端
const clients = new Map();

// 监听 WebSocket 连接
wss.on('connection', (ws) => {
    let clientId = null;

    // 监听客户端消息
    ws.on('message', (data) => {
        const msg = JSON.parse(data);
        console.log('收到消息:', msg);

        switch (msg.type) {
            case 'online':
                // 客户端上线，记录 ID
                clientId = msg.deviceId;
                clients.set(clientId, ws);
                // 广播上线消息
                broadcastMsg({ type: 'online', deviceId: clientId }, clientId);
                break;
            case 'offline':
                // 客户端下线
                if (clients.has(msg.deviceId)) {
                    clients.delete(msg.deviceId);
                    // 广播下线消息
                    broadcastMsg({ type: 'offline', deviceId: msg.deviceId }, msg.deviceId);
                }
                break;
            case 'confirm':
                // 确认消息，转发给目标客户端
                if (clients.has(msg.target)) {
                    clients.get(msg.target).send(JSON.stringify(msg));
                }
                break;
            case 'message':
                // 聊天消息，广播给所有客户端
                broadcastMsg({ 
                    type: 'message', 
                    senderId: msg.senderId, 
                    content: msg.content 
                }, msg.senderId);
                break;
        }
    });

    // 监听连接关闭
    ws.on('close', () => {
        if (clientId && clients.has(clientId)) {
            clients.delete(clientId);
            // 广播下线消息
            broadcastMsg({ type: 'offline', deviceId: clientId }, clientId);
        }
    });

    // 监听错误
    ws.on('error', (err) => {
        console.error('客户端错误:', err);
        if (clientId && clients.has(clientId)) {
            clients.delete(clientId);
        }
    });
});

// 广播消息给所有客户端（排除发送者）
function broadcastMsg(msg, excludeId) {
    for (const [id, client] of clients) {
        if (id !== excludeId && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(msg));
        }
    }
}

// 启动服务器，监听端口（Zeabur 会自动分配端口）
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
    console.log(`WebSocket 服务运行在 ws://localhost:${PORT}`);
});