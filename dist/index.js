/**
 * Chat Sync 插件
 * 作用：监听所有通道的消息，并将消息同步到Gateway的chat系统
 * 这样App和其他Gateway客户端就能收到所有通道的消息
 */
import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
const CHANNEL_ID = 'chat-sync';
// 存储
let config = {
    enabled: true,
    gatewayUrl: 'ws://127.0.0.1:18789',
    sessionKey: 'main'
};
let ws = null;
let runtime = null;
let reconnectTimer = null;
/**
 * 连接到Gateway WebSocket
 */
function connectToGateway() {
    if (ws && ws.readyState === WebSocket.OPEN) {
        return;
    }
    try {
        let url = config.gatewayUrl || 'ws://127.0.0.1:18789';
        // 确保使用ws://协议
        if (url.startsWith('http://')) {
            url = url.replace('http://', 'ws://');
        }
        else if (url.startsWith('https://')) {
            url = url.replace('https://', 'wss://');
        }
        // 添加token参数
        const token = config.gatewayToken || '';
        const fullUrl = token ? `${url}/gateway?token=${encodeURIComponent(token)}` : `${url}/gateway`;
        console.log('[ChatSync] 连接到Gateway:', fullUrl.replace(token, '***'));
        ws = new WebSocket(fullUrl);
        ws.on('open', () => {
            console.log('[ChatSync] Gateway连接已建立');
            // 先发送connect请求 - 符合Gateway协议
            const connectReq = {
                type: 'req',
                id: randomUUID(),
                method: 'connect',
                params: {
                    minProtocol: '0.1',
                    maxProtocol: '0.1',
                    client: 'chat-sync',
                    clientVersion: '0.1.0'
                }
            };
            ws?.send(JSON.stringify(connectReq));
        });
        ws.on('message', (data) => {
            try {
                const msg = JSON.parse(data.toString());
                handleGatewayMessage(msg);
            }
            catch (e) {
                // 忽略非JSON消息
            }
        });
        ws.on('close', () => {
            console.log('[ChatSync] Gateway连接已关闭，尝试重连...');
            scheduleReconnect();
        });
        ws.on('error', (error) => {
            console.error('[ChatSync] Gateway连接错误:', error.message);
        });
    }
    catch (error) {
        console.error('[ChatSync] 连接失败:', error.message);
        scheduleReconnect();
    }
}
/**
 * 调度重连
 */
function scheduleReconnect() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
    }
    reconnectTimer = setTimeout(() => {
        connectToGateway();
    }, 5000);
}
/**
 * 订阅chat事件
 */
function subscribeToChat() {
    if (!ws || ws.readyState !== WebSocket.OPEN)
        return;
    const request = {
        type: 'req',
        id: randomUUID(),
        method: 'node.event',
        params: {
            event: 'chat.subscribe',
            payload: {
                sessionKey: config.sessionKey || 'main'
            }
        }
    };
    ws.send(JSON.stringify(request));
    console.log('[ChatSync] 已订阅chat事件');
}
/**
 * 处理Gateway消息
 */
function handleGatewayMessage(msg) {
    // 处理connect响应
    if (msg.type === 'res' && msg.id) {
        console.log('[ChatSync] Gateway响应:', msg.method);
        // 连接成功后订阅chat
        if (msg.method === 'connect') {
            subscribeToChat();
        }
        return;
    }
    if (msg.type === 'res' && msg.payload?.type === 'hello-ok') {
        console.log('[ChatSync] Gateway认证成功');
    }
}
/**
 * 发送到Gateway chat系统
 */
function sendToGateway(text, sender, isUser) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        console.warn('[ChatSync] Gateway未连接，消息发送失败');
        return false;
    }
    try {
        const request = {
            type: 'req',
            id: randomUUID(),
            method: 'chat.send',
            params: {
                sessionKey: config.sessionKey || 'main',
                message: text,
                sender: sender,
                isUserMessage: isUser,
                idempotencyKey: randomUUID()
            }
        };
        ws.send(JSON.stringify(request));
        console.log('[ChatSync] 消息已同步:', { text: text.substring(0, 30), sender, isUser });
        return true;
    }
    catch (error) {
        console.error('[ChatSync] 发送消息失败:', error.message);
        return false;
    }
}
/**
 * 处理用户发来的消息
 */
function handleIncomingMessage(data) {
    try {
        const message = data.message || data;
        const text = message?.text || message?.content;
        const sender = message?.senderId || message?.routing?.senderId || 'user';
        if (!text)
            return;
        console.log('[ChatSync] 收到用户消息:', text.substring(0, 30));
        sendToGateway(text, sender, true);
    }
    catch (error) {
        console.error('[ChatSync] 处理入站消息失败:', error.message);
    }
}
/**
 * 处理Agent的回复消息
 */
function handleOutgoingMessage(data) {
    try {
        let text = '';
        if (typeof data === 'string') {
            text = data;
        }
        else if (data.text) {
            text = data.text;
        }
        else if (data.content) {
            if (Array.isArray(data.content)) {
                text = data.content.map((c) => c.text || c.content || JSON.stringify(c)).join('\n');
            }
            else {
                text = data.content;
            }
        }
        else if (data.message) {
            const msg = data.message;
            if (typeof msg === 'string') {
                text = msg;
            }
            else if (msg.content) {
                if (Array.isArray(msg.content)) {
                    text = msg.content.map((c) => c.text || c.content || JSON.stringify(c)).join('\n');
                }
                else {
                    text = msg.content;
                }
            }
        }
        if (!text)
            return;
        console.log('[ChatSync] 收到Agent回复:', text.substring(0, 30));
        sendToGateway(text, 'assistant', false);
    }
    catch (error) {
        console.error('[ChatSync] 处理出站消息失败:', error.message);
    }
}
/**
 * 断开Gateway连接
 */
function disconnectGateway() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    if (ws) {
        ws.close();
        ws = null;
    }
}
/**
 * Chat Sync 通道定义
 */
const chatSyncMeta = {
    id: CHANNEL_ID,
    label: 'Chat Sync',
    selectionLabel: 'Chat Sync (消息同步)',
    docsPath: '/channels/chat-sync',
    blurb: '同步所有通道消息到Gateway',
    aliases: ['chat-sync', 'chatsync'],
    order: 99,
};
const chatSyncChannel = {
    id: CHANNEL_ID,
    meta: chatSyncMeta,
    capabilities: {
        chatTypes: ['direct'],
        polls: false,
        threads: false,
        media: false,
        reactions: false,
        edit: false,
        reply: false,
    },
    configSchema: {
        type: 'object',
        properties: {
            enabled: { type: 'boolean', default: true },
            gatewayUrl: { type: 'string', default: 'ws://127.0.0.1:18789' },
            gatewayToken: { type: 'string', default: '' },
            sessionKey: { type: 'string', default: 'main' }
        }
    },
    config: {
        listAccountIds() {
            return ['default'];
        },
        resolveAccount(cfg, accountId) {
            return {
                accountId: accountId || 'default',
                label: cfg?.name || 'Chat Sync'
            };
        },
        defaultAccountId() {
            return 'default';
        }
    },
    status: {
        async check() {
            return {
                status: ws && ws.readyState === WebSocket.OPEN ? 'online' : 'offline',
                message: ws && ws.readyState === WebSocket.OPEN ? '已连接到Gateway' : '未连接'
            };
        }
    },
    gateway: {
        async startAccount(cfg, accountId, runtimeRef) {
            console.log('[ChatSync] 启动消息同步服务, accountId:', accountId);
            console.log('[ChatSync] 配置:', JSON.stringify(cfg));
            config = {
                enabled: true,
                gatewayUrl: cfg.gatewayUrl || 'ws://127.0.0.1:18789',
                gatewayToken: cfg.gatewayToken || '',
                sessionKey: cfg.sessionKey || 'main',
                ...cfg
            };
            runtime = runtimeRef;
            connectToGateway();
            if (runtime) {
                runtime.on?.('message', handleIncomingMessage);
                runtime.on?.('response', handleOutgoingMessage);
            }
        },
        async stopAccount() {
            console.log('[ChatSync] 停止消息同步服务');
            if (runtime) {
                runtime.off?.('message', handleIncomingMessage);
                runtime.off?.('response', handleOutgoingMessage);
            }
            disconnectGateway();
        }
    }
};
/**
 * 插件导出
 */
let runtimeGlobal = null;
const plugin = {
    id: CHANNEL_ID,
    name: 'Chat Sync',
    description: '同步所有通道消息到Gateway chat系统',
    register(api) {
        console.log('[ChatSync] 注册通道插件');
        api.registerChannel({ plugin: chatSyncChannel });
    },
    async start(api, runtime) {
        console.log('[ChatSync] 插件启动');
        runtimeGlobal = runtime;
        // 从配置获取设置
        const pluginConfig = api.getConfig?.() || {};
        const cfg = {
            gatewayUrl: pluginConfig.gatewayUrl || 'ws://127.0.0.1:18789',
            gatewayToken: pluginConfig.gatewayToken || '',
            sessionKey: pluginConfig.sessionKey || 'main'
        };
        config = { ...config, ...cfg };
        connectToGateway();
        // 监听全局消息事件
        if (runtime) {
            runtime.on?.('message', handleIncomingMessage);
            runtime.on?.('response', handleOutgoingMessage);
            console.log('[ChatSync] 已绑定全局消息事件');
        }
    },
    async stop() {
        console.log('[ChatSync] 插件停止');
        if (runtimeGlobal) {
            runtimeGlobal.off?.('message', handleIncomingMessage);
            runtimeGlobal.off?.('response', handleOutgoingMessage);
        }
        disconnectGateway();
    }
};
export default plugin;
export { chatSyncChannel };
