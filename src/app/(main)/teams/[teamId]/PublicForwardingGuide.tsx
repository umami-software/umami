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
import { getPublicForwardingGuide } from '@/lib/public-forwarding';

type ReadyGuide = Extract<ReturnType<typeof getPublicForwardingGuide>, { status: 'ready' }>;

export function PublicForwardingGuide({ publicUrl }: { publicUrl: string }) {
  const { t, labels, messages } = useMessages();
  const config = useConfig();
  const collectorUrl = `${globalThis.location?.origin || ''}${process.env.basePath || ''}`;
  const guide = getPublicForwardingGuide(publicUrl, collectorUrl, {
    scriptPath: config?.trackerScriptName?.split(',')[0]?.trim(),
    collectPath: config?.collectApiEndpoint,
  });
  const notices = {
    empty: messages.publicForwardingEmpty,
    'invalid-public-url': messages.publicForwardingInvalid,
    'invalid-collector-url': messages.publicForwardingUnavailable,
    'unsupported-path': messages.publicForwardingUnsupportedPath,
    'same-url': messages.publicForwardingSameUrl,
    'path-mismatch': messages.publicForwardingPathMismatch,
  };

  return (
    <Row>
      <DialogButton
        label={t(labels.setUpForwarding)}
        variant="quiet"
        size="sm"
        type="button"
        width="720px"
      >
        {({ close }) => (
          <Column gap="6">
            <Text color="muted">{t(messages.publicForwardingIntro)}</Text>
            {guide.status === 'ready' ? (
              <ForwardingSteps guide={guide} />
            ) : (
              <Text>{t(notices[guide.status], { path: process.env.basePath || '/' })}</Text>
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
        <Text color="muted">{t(messages.publicForwardingMapping)}</Text>
      </Column>
      <ol className="list-decimal space-y-6 pl-5">
        <li>
          <Column gap="3">
            <Heading size="sm">{t(labels.prepareHostname)}</Heading>
            <Text>{t(messages.publicForwardingDns, { hostname: guide.publicHostname })}</Text>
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
                      <Text>
                        {t(messages.publicForwardingCloudflare, { hostname: guide.publicHostname })}
                      </Text>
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
                    <Text>{t(messages.publicForwardingCloudflareUnavailable)}</Text>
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
            <Text>{t(messages.publicForwardingVerify)}</Text>
          </Column>
        </li>
      </ol>
    </>
  );
}
