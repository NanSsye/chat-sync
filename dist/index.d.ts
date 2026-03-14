/**
 * Chat Sync 插件
 * 作用：监听所有通道的消息，并将消息同步到Gateway的chat系统
 * 这样App和其他Gateway客户端就能收到所有通道的消息
 */
interface ChatSyncConfig {
    enabled?: boolean;
    name?: string;
    gatewayUrl?: string;
    gatewayToken?: string;
    sessionKey?: string;
}
declare const chatSyncChannel: {
    id: string;
    meta: {
        id: string;
        label: string;
        selectionLabel: string;
        docsPath: string;
        blurb: string;
        aliases: string[];
        order: number;
    };
    capabilities: {
        chatTypes: string[];
        polls: boolean;
        threads: boolean;
        media: boolean;
        reactions: boolean;
        edit: boolean;
        reply: boolean;
    };
    configSchema: {
        type: string;
        properties: {
            enabled: {
                type: string;
                default: boolean;
            };
            gatewayUrl: {
                type: string;
                default: string;
            };
            gatewayToken: {
                type: string;
                default: string;
            };
            sessionKey: {
                type: string;
                default: string;
            };
        };
    };
    config: {
        listAccountIds(): string[];
        resolveAccount(cfg: ChatSyncConfig, accountId: string): {
            accountId: string;
            label: string;
        };
        defaultAccountId(): string;
    };
    status: {
        check(): Promise<{
            status: string;
            message: string;
        }>;
    };
    gateway: {
        startAccount(cfg: ChatSyncConfig, accountId: string, runtimeRef: any): Promise<void>;
        stopAccount(): Promise<void>;
    };
};
declare const plugin: {
    id: string;
    name: string;
    description: string;
    register(api: any): void;
    start(api: any, runtime: any): Promise<void>;
    stop(): Promise<void>;
};
export default plugin;
export { chatSyncChannel };
