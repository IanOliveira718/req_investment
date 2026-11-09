import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

/**
 * OpenTelemetry: precisa ser carregado antes de qualquer outro módulo para instrumentar HTTP,
 * Express, Prisma (pg), Redis etc. Exporta via OTLP (OTEL_EXPORTER_OTLP_ENDPOINT).
 * Desligado por padrão em desenvolvimento (OTEL_ENABLED=false).
 */
if (process.env['OTEL_ENABLED'] === 'true') {
  const sdk = new NodeSDK({
    serviceName: `${process.env['OTEL_SERVICE_NAME'] ?? 'reqinv'}-api`,
    instrumentations: [getNodeAutoInstrumentations({ '@opentelemetry/instrumentation-fs': { enabled: false } })],
  });
  sdk.start();
  process.once('SIGTERM', () => {
    void sdk.shutdown();
  });
}
