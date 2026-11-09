import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

/** OpenTelemetry do worker (mesma configuração da API, outro service name). */
if (process.env['OTEL_ENABLED'] === 'true') {
  const sdk = new NodeSDK({
    serviceName: `${process.env['OTEL_SERVICE_NAME'] ?? 'reqinv'}-worker`,
    instrumentations: [getNodeAutoInstrumentations({ '@opentelemetry/instrumentation-fs': { enabled: false } })],
  });
  sdk.start();
  process.once('SIGTERM', () => {
    void sdk.shutdown();
  });
}
