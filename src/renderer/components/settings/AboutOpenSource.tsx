import { StarIcon } from '@heroicons/react/24/solid';
import React, { useEffect, useState } from 'react';

import { BRAND } from '../../../brand';
import {
  DSH_ENGINE_NAME,
  DSH_OPEN_SOURCE_REPO_URL,
  OPEN_SOURCE_FORK_URL,
  OPEN_SOURCE_LICENSE_URL,
  OPEN_SOURCE_REPO_URL,
} from '../../constants/openSource';
import { i18nService } from '../../services/i18n';
import GitHubMarkIcon from '../icons/GitHubMarkIcon';
import RepoForkedIcon from '../icons/RepoForkedIcon';
import { SETTINGS_DESCRIPTION_TEXT, SETTINGS_ITEM_TITLE_TEXT } from './settingsTypography';

export const AboutOpenSourceAction = {
  OpenRepo: 'open_source_repo',
  OpenLicense: 'open_source_license',
  OpenEngineRepo: 'open_source_engine_repo',
  StarPromptStar: 'star_prompt_star',
  StarPromptFork: 'star_prompt_fork',
} as const;
export type AboutOpenSourceAction = typeof AboutOpenSourceAction[keyof typeof AboutOpenSourceAction];

interface AboutOpenSourceProps {
  onAction: (action: AboutOpenSourceAction) => void;
}

const infoRowClassName = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3';
const infoRowLinkClassName = `min-w-0 break-all text-right ${SETTINGS_DESCRIPTION_TEXT} text-secondary hover:text-foreground bg-transparent border-none appearance-none px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded-md cursor-pointer focus:outline-none hover:bg-surface-raised transition-colors`;
const promptButtonClassName = 'inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-raised';

const openExternalLink = (url: string): void => {
  void window.electron.shell.openExternal(url);
};

/** Info-card rows for the repository and license; rendered inside the About card. */
export const AboutOpenSourceRows: React.FC<AboutOpenSourceProps> = ({ onAction }) => {
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [bundleLoading, setBundleLoading] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [bundleText, setBundleText] = useState<string>('');
  const [bundleCounts, setBundleCounts] = useState<{ shipped: number; total: number; dshRuntime: number } | null>(null);
  const [draftNotice, setDraftNotice] = useState<string>('DRAFT — FOR LEGAL REVIEW');

  useEffect(() => {
    if (!licensesOpen || bundleText) return;
    const loader = window.electron?.licenses?.getBundle;
    if (!loader) return;
    let active = true;
    setBundleLoading(true);
    setBundleError(null);
    void loader()
      .then((res) => {
        if (!active) return;
        if (res.ok && res.thirdPartyLicensesText) {
          setBundleText(res.thirdPartyLicensesText);
          if (res.draftNotice) setDraftNotice(res.draftNotice);
          if (res.manifest?.counts) {
            setBundleCounts({
              shipped: res.manifest.counts.shipped,
              total: res.manifest.counts.total,
              dshRuntime: res.manifest.counts.dshRuntime,
            });
          }
        } else {
          setBundleError(res.error || 'Could not load packaged license bundle.');
        }
      })
      .catch((err) => {
        if (active) setBundleError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setBundleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [licensesOpen, bundleText]);

  return (
    <>
      <div className={infoRowClassName}>
        <span className={`shrink-0 ${SETTINGS_ITEM_TITLE_TEXT} text-foreground`}>{i18nService.t('aboutSourceCode')}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAction(AboutOpenSourceAction.OpenRepo);
            openExternalLink(OPEN_SOURCE_REPO_URL);
          }}
          className={infoRowLinkClassName}
        >
          {OPEN_SOURCE_REPO_URL}
        </button>
      </div>
      <div className={infoRowClassName}>
        <span className={`shrink-0 ${SETTINGS_ITEM_TITLE_TEXT} text-foreground`}>Open Source Licenses</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAction(AboutOpenSourceAction.OpenLicense);
            setLicensesOpen(true);
          }}
          className={infoRowLinkClassName}
        >
          View Licenses (MIT &amp; Third-Party)
        </button>
      </div>

      {licensesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setLicensesOpen(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-semibold text-foreground">Open Source Licenses</h3>
              <button
                type="button"
                onClick={() => setLicensesOpen(false)}
                className="rounded-md px-2 py-1 text-xs text-secondary hover:bg-surface-raised hover:text-foreground"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-secondary">
              <div className="rounded-lg border border-border bg-surface-raised/50 p-3">
                <p className="font-medium text-foreground">{BRAND.name}</p>
                <p className="mt-1">
                  Based on {BRAND.originName} (MIT License, Copyright (c) 2026 {BRAND.originAuthor}).
                </p>
                <button
                  type="button"
                  onClick={() => openExternalLink(OPEN_SOURCE_LICENSE_URL)}
                  className="mt-1.5 text-left text-primary underline"
                >
                  {OPEN_SOURCE_LICENSE_URL}
                </button>
              </div>
              <div className="rounded-lg border border-border bg-surface-raised/50 p-3">
                <p className="font-medium text-foreground">{DSH_ENGINE_NAME} &amp; OpenClaw</p>
                <p className="mt-1">
                  Bundled agent runtime components licensed under the MIT License.
                </p>
                <button
                  type="button"
                  onClick={() => openExternalLink(DSH_OPEN_SOURCE_REPO_URL)}
                  className="mt-1.5 text-left text-primary underline"
                >
                  {DSH_OPEN_SOURCE_REPO_URL}
                </button>
              </div>
              <div className="rounded-lg border border-border bg-surface-raised/50 p-3">
                <p className="font-medium text-foreground">
                  Third-Party Dependencies &amp; SBOM ({draftNotice})
                </p>
                <p className="mt-1">
                  {BRAND.name} ships full open-source notices and a CycloneDX 1.5 SBOM (
                  <code>resources/licenses/sbom.json</code>, <code>THIRD_PARTY_LICENSES.txt</code>, and{' '}
                  <code>NOTICE.md</code>), including LGPL-3.0-or-later replaceability details for{' '}
                  <code>@img/sharp</code>/<code>libvips</code> (unpacked shared libraries) and MPL-2.0
                  notices for the <code>@deepseek-ai/libreoffice-kit</code> wrapper.
                </p>
                {bundleCounts && (
                  <p className="mt-1 text-xs text-secondary">
                    Shipped desktop + runtime components: <strong>{bundleCounts.shipped}</strong> (DSH runtime:{' '}
                    {bundleCounts.dshRuntime}; whole repository incl. dev/server/web: {bundleCounts.total}).
                  </p>
                )}
                {bundleLoading && (
                  <p className="mt-2 text-xs text-secondary">Loading packaged license notices…</p>
                )}
                {bundleError && (
                  <p className="mt-2 text-xs text-amber-500">{bundleError}</p>
                )}
                {bundleText && (
                  <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap rounded border border-border bg-surface p-2 text-[11px] font-mono text-foreground">
                    {bundleText}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/** Permanent invitation to star or fork the repository, shown below the About card. */
export const AboutOpenSourceStarPrompt: React.FC<AboutOpenSourceProps> = ({ onAction }) => (
  <div className="mt-4 flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface-raised/60 px-4 py-3">
    <div className="flex min-w-0 grow basis-72 items-center gap-3">
      <GitHubMarkIcon className="h-6 w-6 shrink-0 text-foreground" />
      <div className="min-w-0">
        <p className={`${SETTINGS_ITEM_TITLE_TEXT} font-medium text-foreground`}>
          {i18nService.t('aboutOpenSourceStarPromptTitle')}
        </p>
        <p className={`mt-0.5 ${SETTINGS_DESCRIPTION_TEXT} text-secondary`}>
          {i18nService.t('aboutOpenSourceStarPrompt')}
        </p>
      </div>
    </div>
    <div className="ml-auto flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction(AboutOpenSourceAction.StarPromptStar);
          openExternalLink(OPEN_SOURCE_REPO_URL);
        }}
        className={promptButtonClassName}
      >
        <StarIcon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        {i18nService.t('aboutOpenSourceStar')}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction(AboutOpenSourceAction.StarPromptFork);
          openExternalLink(OPEN_SOURCE_FORK_URL);
        }}
        className={promptButtonClassName}
      >
        <RepoForkedIcon className="h-3.5 w-3.5" />
        {i18nService.t('aboutOpenSourceFork')}
      </button>
    </div>
  </div>
);

/** Footer acknowledgement for the bundled DeepSeek Harness engine. */
export const AboutEngineAcknowledgement: React.FC<AboutOpenSourceProps> = ({ onAction }) => {
  const [before, after = ''] = i18nService.t('aboutEngineAcknowledgement').split('{link}');

  return (
    <p className="mt-4 text-center text-xs text-secondary">
      {before}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction(AboutOpenSourceAction.OpenEngineRepo);
          openExternalLink(DSH_OPEN_SOURCE_REPO_URL);
        }}
        className="inline bg-transparent border-none appearance-none p-0 text-inherit underline decoration-secondary/40 underline-offset-2 cursor-pointer hover:text-foreground hover:decoration-foreground/60 focus:outline-none focus-visible:underline transition-colors"
      >
        {DSH_ENGINE_NAME}
      </button>
      {after}
    </p>
  );
};
