import {
  Button,
  Column,
  Heading,
  Row,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextField,
} from '@umami/react-zen';
import { ExternalLink } from '@/components/common/ExternalLink';
import { useConfig, useMessages } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';
import { getPublicForwardingGuide, getTrackingForwardingGuide } from '@/lib/public-forwarding';

type ReadyGuide = Extract<
  ReturnType<typeof getPublicForwardingGuide> | ReturnType<typeof getTrackingForwardingGuide>,
  { status: 'ready' }
>;

export function PublicForwardingGuide({
  publicUrl,
  type,
}: {
  publicUrl: string;
  type?: 'link' | 'pixel';
}) {
  const { t, labels, messages } = useMessages();
  const config = useConfig();
  const collectorUrl = `${globalThis.location?.origin || ''}${process.env.basePath || ''}`;
  const guide = type
    ? getTrackingForwardingGuide(type, publicUrl, collectorUrl)
    : getPublicForwardingGuide(publicUrl, collectorUrl, {
        scriptPath: config?.trackerScriptName?.split(',')[0]?.trim(),
        collectPath: config?.collectApiEndpoint,
      });
  const fieldLabel = t(
    type === 'link' ? labels.linkUrl : type === 'pixel' ? labels.pixelUrl : labels.publicUrl,
  );
  const actionLabel = t(
    type === 'link'
      ? labels.setUpLinkForwarding
      : type === 'pixel'
        ? labels.setUpPixelForwarding
        : labels.setUpForwarding,
  );
  const notices = {
    empty: type ? messages.trackingForwardingEmpty : messages.publicForwardingEmpty,
    'invalid-public-url': type
      ? messages.trackingForwardingInvalid
      : messages.publicForwardingInvalid,
    'invalid-collector-url': messages.publicForwardingUnavailable,
    'unsupported-path': messages.publicForwardingUnsupportedPath,
    'same-url': type ? messages.trackingForwardingSameUrl : messages.publicForwardingSameUrl,
    'overlapping-paths': messages.trackingForwardingOverlappingPaths,
    'path-mismatch': messages.publicForwardingPathMismatch,
  };

  return (
    <Row>
      <DialogButton label={actionLabel} variant="quiet" size="sm" type="button" width="720px">
        {({ close }) => (
          <Column gap="6">
            <Text color="muted">
              {t(type ? messages.trackingForwardingIntro : messages.publicForwardingIntro, {
                label: fieldLabel,
              })}
            </Text>
            {guide.status === 'ready' ? (
              <ForwardingSteps guide={guide} />
            ) : (
              <Text>
                {t(notices[guide.status], { path: process.env.basePath || '/', label: fieldLabel })}
              </Text>
            )}
            <Row justifyContent="flex-end">
              <Button type="button" onPress={close}>
                {t(labels.close)}
              </Button>
            </Row>
          </Column>
        )}
      </DialogButton>
    </Row>
  );
}

function ForwardingSteps({ guide }: { guide: ReadyGuide }) {
  const { t, labels, messages } = useMessages();
  const isApp = guide.scope === 'app';
  const isRootEndpoint = !isApp && !guide.publicPath;
  const canUseCustomDomain = guide.publicHostname !== new URL(guide.collectorBaseUrl).hostname;
  const cloudflareMessage = isApp
    ? messages.publicForwardingCloudflare
    : !canUseCustomDomain
      ? messages.trackingForwardingCloudflareRoute
      : isRootEndpoint
        ? messages.publicForwardingCloudflare
        : messages.trackingForwardingCloudflare;

  return (
    <>
      <Column gap="3">
        <TextField
          label={t(labels.urlMapping)}
          value={`${guide.sourcePattern}\n→ ${guide.destinationPattern}`}
          isReadOnly
          asTextArea
          rows={2}
          wrap="off"
          resize="none"
          className="font-mono"
        />
        <Text color="muted">
          {t(isApp ? messages.publicForwardingMapping : messages.trackingForwardingMapping)}
        </Text>
        {isRootEndpoint && <Text>{t(messages.trackingForwardingRoot)}</Text>}
      </Column>
      <ol className="list-decimal space-y-6 pl-5">
        <li>
          <Column gap="3">
            <Heading size="sm">{t(labels.prepareHostname)}</Heading>
            <Text>
              {t(
                isApp || isRootEndpoint
                  ? messages.publicForwardingDns
                  : messages.trackingForwardingDns,
                { hostname: guide.publicHostname },
              )}
            </Text>
          </Column>
        </li>
        <li>
          <Column gap="3">
            <Heading size="sm">{t(labels.configureForwarding)}</Heading>
            <Tabs defaultSelectedKey="nginx">
              <TabList>
                <Tab id="nginx">{t(labels.nginx)}</Tab>
                <Tab id="cloudflare">{t(labels.cloudflare)}</Tab>
              </TabList>
              <TabPanel id="nginx">
                <Column gap="3">
                  <Text>
                    {t(messages.publicForwardingNginx, { hostname: guide.publicHostname })}
                  </Text>
                  <TextField
                    aria-label={t(labels.nginxConfiguration)}
                    value={guide.nginxConfig}
                    isReadOnly
                    allowCopy
                    asTextArea
                    rows={10}
                    wrap="off"
                    resize="none"
                    className="code-textarea font-mono"
                  />
                  <ExternalLink href="https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass">
                    {t(labels.documentation)}
                  </ExternalLink>
                </Column>
              </TabPanel>
              <TabPanel id="cloudflare">
                <Column gap="3">
                  {guide.cloudflareRoutes ? (
                    <>
                      <Text>{t(cloudflareMessage, { hostname: guide.publicHostname })}</Text>
                      <Text color="muted">{t(messages.publicForwardingClientIp)}</Text>
                      {guide.cloudflareRoutes.map(route => (
                        <TextField
                          key={route}
                          label={t(labels.workerRoute)}
                          value={route}
                          isReadOnly
                          allowCopy
                        />
                      ))}
                      <TextField
                        aria-label={t(labels.cloudflareWorker)}
                        value={guide.cloudflareWorker}
                        isReadOnly
                        allowCopy
                        asTextArea
                        rows={10}
                        wrap="off"
                        resize="none"
                        className="code-textarea font-mono"
                      />
                    </>
                  ) : (
                    <Text>
                      {t(
                        isApp
                          ? messages.publicForwardingCloudflareUnavailable
                          : messages.trackingForwardingCloudflareUnavailable,
                      )}
                    </Text>
                  )}
                  <ExternalLink href="https://developers.cloudflare.com/workers/configuration/routing/">
                    {t(labels.documentation)}
                  </ExternalLink>
                </Column>
              </TabPanel>
            </Tabs>
          </Column>
        </li>
        <li>
          <Column gap="3">
            <Heading size="sm">{t(labels.verifyForwarding)}</Heading>
            <Text>
              {t(isApp ? messages.publicForwardingVerify : messages.trackingForwardingVerify)}
            </Text>
          </Column>
        </li>
      </ol>
    </>
  );
}
