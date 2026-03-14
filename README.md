# Chat Sync 插件

同步所有通道消息到 Gateway chat 系统，让 App 和其他 Gateway 客户端能实时收到所有消息。

## 功能

- 监听 OpenClaw 所有通道的消息（飞书、微信、wx-filehelper 等）
- 将消息实时同步到 Gateway 的 chat 系统
- 支持自动重连
- App 订阅 `chat.subscribe` 即可收到所有通道的消息

## 适用场景

- 在 Control UI 和 Android 客户端之间同步消息
- 让多个客户端同时收到所有通道的消息
- 实现消息的实时互通

## 工作原理

```
┌─────────┐   ┌─────────┐   ┌─────────────┐
│  飞书   │   │  微信   │   │ chat-sync   │ ← 本插件
└────┬────┘   └────┬────┘   └──────┬──────┘
     │             │               │
     └─────────────┴───────────────┘
                     │
              ┌──────▼──────┐
              │   Runtime   │
              └──────┬──────┘
                     │
         ┌───────────┴───────────┐
         │      Gateway          │
         │   (chat.send/subscribe)│
         └───────────┬───────────┘
                     │
          ┌──────────▼──────────┐
          │                      │
     ┌────▼────┐          ┌────▼────┐
     │ Control │          │ Android │
     │   UI   │          │  客户端  │
     └─────────┘          └─────────┘
```

## 安装

### 1. 安装依赖

```bash
cd /path/to/openclaw/extensions/chat-sync
npm install ws
```

### 2. 编译 TypeScript

```bash
npm run build
# 或
./node_modules/.bin/tsc
```

### 3. 配置 openclaw.json

在 `openclaw.json` 的 `plugins` 部分添加：

```json
{
  "plugins": {
    "allow": ["chat-sync"],
    "load": {
      "paths": ["/home/nans/.openclaw/extensions/chat-sync"]
    },
    "entries": {
      "chat-sync": {
        "enabled": true,
        "config": {
          "gatewayUrl": "ws://127.0.0.1:18789",
          "gatewayToken": "你的GatewayToken",
          "sessionKey": "main"
        }
      }
    }
  }
}
```

### 4. 添加 Binding（可选）

如果需要让 chat-sync 通道也绑定到 agent：

```json
{
  "bindings": [
    {
      "agentId": "main",
      "match": {
        "channel": "chat-sync",
        "accountId": "default"
      }
    }
  ]
}
```

### 5. 重启 Gateway

```bash
pkill -f openclaw-gateway
openclaw gateway start
# 或
systemctl restart openclaw-gateway
```

## 配置参数说明

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `gatewayUrl` | Gateway WebSocket 地址 | `ws://127.0.0.1:18789` |
| `gatewayToken` | Gateway 认证 Token（从配置文件中获取） | 无 |
| `sessionKey` | 同步到的会话 Key | `main` |

## 获取 Gateway Token

在 `openclaw.json` 中找到：

```json
{
  "gateway": {
    "auth": {
      "token": "你的token"
    }
  }
}
```

## 验证安装

查看日志确认插件启动成功：

```bash
openclaw logs --limit 50 | grep -i chatsync
```

成功日志：
```
[ChatSync] 注册通道插件
[ChatSync] 启动消息同步服务
[ChatSync] 连接到Gateway: ws://127.0.0.1:18789/gateway
[ChatSync] Gateway连接已建立
[ChatSync] 已订阅chat事件
```

## 常见问题

### 1. 插件加载失败 - accountIds is not iterable

**原因**：插件的 `listAccountIds` 方法使用了 async 语法但返回格式不对。

**解决**：确保 `listAccountIds` 和 `resolveAccount` 方法不是 async：

```typescript
config: {
  listAccountIds() {
    return ['default'];
  },
  resolveAccount(cfg: ChatSyncConfig, accountId: string) {
    return {
      accountId: accountId || 'default',
      label: cfg?.name || 'Chat Sync'
    };
  },
}
```

### 2. Gateway 连接失败 - first request must be connect

**原因**：插件没有正确实现 Gateway WebSocket 握手协议。

**解决**：连接成功后需要先发送 connect 请求：

```typescript
ws.on('open', () => {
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
```

收到 connect 响应后再订阅 chat 事件。

### 3. 插件 ID 不匹配

**原因**：插件配置路径指向了 `dist` 目录，但原始路径也在配置中。

**解决**：只保留一个路径，不要同时配置原始路径和 dist 路径。

## 使用场景示例

### Control UI + Android 客户端同步

1. 安装并配置 chat-sync 插件
2. 打开 Control UI（Web）
3. 打开 Android 客户端
4. 从任一端发送消息，另一端都能实时收到

### 发送消息到微信文件助手

使用 wechat-869-media-sender 插件发送文字：

```bash
python3 ~/.openclaw/skills/wechat-869-media-sender/scripts/send_869_media.py send-text --to "filehelper" --text "测试消息"
```

## 技术细节

- 插件通过 WebSocket 连接到 Gateway
- 使用 `chat.subscribe` 订阅消息事件
- 消息通过 `chat.send` 方法同步到 chat 系统
- 支持自动重连（5秒后重试）

## License

MIT
