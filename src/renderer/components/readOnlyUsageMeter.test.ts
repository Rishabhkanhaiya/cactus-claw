import { configureStore } from '@reduxjs/toolkit';
import { AuthSessionStatus } from '@shared/auth/constants';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, test } from 'vitest';

import { i18nService } from '../services/i18n';
import { type RootState, store } from '../store';
import type { CoworkMessage } from '../types/cowork';
import AssistantTurnBlock from './cowork/AssistantTurnBlock';
import { buildConversationTurns, buildDisplayItems } from './cowork/messageDisplayUtils';
import HomeCreditsBadge from './HomeCreditsBadge';
import { UserMenu } from './LoginButton';

afterEach(() => {
  i18nService.setLanguage('zh', { persist: false });
});

const makeState = (authOverrides: Partial<RootState['auth']> = {}): RootState => {
  const base = store.getState();
  return {
    ...base,
    auth: {
      ...base.auth,
      isLoggedIn: true,
      isLoading: false,
      sessionStatus: AuthSessionStatus.Authenticated,
      ownerAccountKey: 'https://api.cactusclaw.dev:user-1',
      ...authOverrides,
    },
  };
};

const renderWithStore = (state: RootState, element: React.ReactElement): string =>
  renderToStaticMarkup(
    React.createElement(Provider, {
      store: configureStore({ reducer: () => state }),
      children: element,
    }),
  );

describe('read-only usage meter & limit reached UI (no payment screens)', () => {
  test('HomeCreditsBadge shows remaining credits and flags Limit reached at zero without payment CTAs', () => {
    i18nService.setLanguage('en', { persist: false });
    const activeHtml = renderWithStore(
      makeState({
        quota: {
          planName: 'Free',
          subscriptionStatus: 'free',
          creditsLimit: 500,
          creditsUsed: 300,
          creditsRemaining: 200,
        },
      }),
      React.createElement(HomeCreditsBadge),
    );
    expect(activeHtml).toContain('200');
    expect(activeHtml).not.toContain('Limit reached');
    expect(activeHtml).not.toMatch(/Upgrade|Top Up|Buy|Recharge/i);

    const exhaustedHtml = renderWithStore(
      makeState({
        quota: {
          planName: 'Free',
          subscriptionStatus: 'free',
          creditsLimit: 500,
          creditsUsed: 500,
          creditsRemaining: 0,
        },
      }),
      React.createElement(HomeCreditsBadge),
    );
    expect(exhaustedHtml).toContain('Limit reached');
    expect(exhaustedHtml).not.toMatch(/Upgrade|Top Up|Buy|Recharge/i);
  });

  test('LoginButton UserMenu renders read-only usage progress bar, plan label, and Limit reached without upgrade/recharge links', () => {
    i18nService.setLanguage('en', { persist: false });
    const html = renderWithStore(
      makeState({
        user: { yid: 'u1', nickname: 'Rishabh', avatarUrl: null },
        quota: {
          planName: 'Pro',
          subscriptionStatus: 'active',
          creditsLimit: 1000,
          creditsUsed: 1000,
          creditsRemaining: 0,
        },
      }),
      React.createElement(UserMenu, {
        dailyCheckInSnapshot: null,
        onClose: () => {},
        onOpenFinalReward: () => {},
        pennyActivityEntryVisible: false,
        startupCreditEntry: { resolved: true, available: false, label: '' },
      }),
    );

    expect(html).toContain('Pro');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain('Used 1000 / 1000');
    expect(html).toContain('Limit reached');
    expect(html).not.toMatch(/Upgrade|Top Up|Buy|Recharge|0\.01/i);
  });

  test('AssistantTurnBlock replaces quota purchase banner with plain read-only Limit reached alert', () => {
    i18nService.setLanguage('en', { persist: false });
    const messages: CoworkMessage[] = [
      { id: 'u1', type: 'user', content: 'Run task', timestamp: 1_000 },
      {
        id: 'sys-1',
        type: 'system',
        content: '',
        timestamp: 2_000,
        metadata: {
          error: '{"code":40202,"error":"monthly_spend_cap_reached","message":"Monthly credits limit reached."}',
        },
      },
    ];
    const turn = buildConversationTurns(buildDisplayItems(messages))[0];
    const turnStore = configureStore({
      reducer: {
        auth: () => ({
          isLoggedIn: true,
          quota: {
            planName: 'Free',
            subscriptionStatus: 'free',
            creditsLimit: 500,
            creditsUsed: 500,
            creditsRemaining: 0,
          },
          creditQuotaSnapshot: null,
        }),
        cowork: () => ({ isStreaming: false, currentSession: null }),
        enterpriseAccount: () => ({ context: null }),
      },
    });

    const html = renderToStaticMarkup(
      React.createElement(Provider, {
        store: turnStore,
        children: React.createElement(AssistantTurnBlock, {
          turn,
          isStreamingTurn: false,
          onForkMessage: () => {},
        }),
      }),
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('Limit reached');
    expect(html).not.toContain('Buy');
    expect(html).not.toContain('Upgrade');
    expect(html).not.toContain('cactusclaw.example.com');
  });
});
