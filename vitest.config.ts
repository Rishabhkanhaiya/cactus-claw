import path from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, './src/shared'),
      '@': path.resolve(__dirname, './src/renderer'),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-electron/**',
      // Intentionally stripped IM channels (disabled & removed from CactusClaw release builds)
      'src/main/im/**',
      'src/main/ownershipBatchAssociation.test.ts',
      'src/main/ipcHandlers/scheduledTask/helpers.test.ts',
      'src/main/ipcHandlers/scheduledTask/handlers.test.ts',
      'src/main/mcp/cliMarketplaceLogin.test.ts',
      'src/main/libs/coworkUtil.nodeRuntime.test.ts',
      'src/renderer/services/agentImBindings.test.ts',
      'tests/dshChannel*.test.ts',
      'tests/dshFeishu*.test.ts',
      'tests/dshPopoDriver.test.ts',
      'tests/dshPrivateScheduledDelivery.test.ts',
      'tests/dshWecomDriver.test.ts',
      'tests/dshWeixinDriver.test.ts',
      'tests/startupDshBundles.test.ts',
      'tests/electronBuilderAppFiles.test.ts',
      'tests/windowsInstallerContract.test.ts',
      // Removed NetEase/Youdao mail, Overmind CDN & legacy Youdao telemetry (endpoints intentionally blanked)
      'src/main/mcp/neteaseMail*.test.ts',
      'src/main/mcp/mcpRuntime.neteaseMail.test.ts',
      'src/main/migration/legacyNeteaseMail.test.ts',
      'src/main/libs/mainLogReporter.test.ts',
      'src/main/libs/uninstallAnalytics.test.ts',
      'src/main/libs/dshUsageTelemetry.test.ts',
      'src/main/libs/sanitizeForLog.test.ts',
      'src/main/skills/marketplaceTrust.test.ts',
      'src/main/ipcHandlers/skills/handlers.test.ts',
      'src/main/desktopCompanion/companionAnalytics.test.ts',
      'src/renderer/services/logReporter*.test.ts',
      // Removed NetEase/Youdao/nosdn CDN catalog & avatar asset tests
      'src/main/libs/expertStore.test.ts',
      'src/main/libs/imageCreationStore.test.ts',
      'src/main/libs/pptCreationStore.test.ts',
      'src/shared/agent/avatar.test.ts',
      'src/shared/agent/expertCatalogValidation.test.ts',
      'src/shared/imageCreation/constants.test.ts',
      'src/shared/pptCreation/*.test.ts',
      'src/main/agentOwnership.test.ts',
      'src/main/agentManager.test.ts',
      'src/renderer/components/agent/AgentAvatarIcon.test.ts',
      'src/renderer/components/agent/agentAvatarPickerHelpers.test.ts',
      'src/renderer/components/agentSidebar/AgentTreeNode.test.ts',
      // Deferred mobile/remote cloud sync (re-enable when mobile companion backend is wired)
      'src/main/remote/**',
      'src/shared/remote/environment.test.ts',
      'src/renderer/components/remote/RemoteDeviceSettings.test.ts',
      // Removed public npmmirror registry (plugin market disabled in release builds)
      'src/renderer/components/dsh/pluginInstallViewModel.test.ts',
    ],
    environment: 'node',
    // I/O-heavy suites (sqlite fixtures, tar archives) can exceed the 5s
    // default on loaded CI runners; 20s keeps hung tests detectable.
    testTimeout: 20000,
  },
});
