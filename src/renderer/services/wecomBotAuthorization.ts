export interface BotInfo {
  botid: string;
  secret: string;
  botName?: string;
}

export async function authorizeWecomBot(): Promise<BotInfo> {
  throw new Error('WeCom channel has been removed.');
}
