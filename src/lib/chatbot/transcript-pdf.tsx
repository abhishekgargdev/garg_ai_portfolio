import React from 'react';
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
  type DocumentProps,
} from '@react-pdf/renderer';
import type { AdminChatDetailResponse } from '@/types/chatbot';

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#14B8A6',
    paddingBottom: 12,
    marginBottom: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#050A14',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 9,
    color: '#475569',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    padding: 10,
    marginBottom: 16,
  },
  metaItem: {
    width: '50%',
    marginBottom: 4,
  },
  metaLabel: {
    fontSize: 8,
    color: '#64748B',
    textTransform: 'uppercase',
  },
  metaValue: {
    fontSize: 9.5,
    color: '#0F172A',
    fontWeight: 'bold',
  },
  summaryBox: {
    backgroundColor: '#F0FDFA',
    borderLeftWidth: 3,
    borderLeftColor: '#14B8A6',
    padding: 10,
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: '#0F766E',
    marginBottom: 3,
    textTransform: 'uppercase',
  },
  summaryText: {
    fontSize: 9.5,
    lineHeight: 1.45,
    color: '#1E293B',
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#050A14',
    marginBottom: 10,
  },
  messageBlock: {
    marginBottom: 10,
    padding: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  userBlock: {
    backgroundColor: '#F8FAFC',
  },
  assistantBlock: {
    backgroundColor: '#FFFFFF',
    borderLeftWidth: 2.5,
    borderLeftColor: '#0EA5E9',
  },
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  roleLabel: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: '#0F172A',
    textTransform: 'uppercase',
  },
  timestamp: {
    fontSize: 8,
    color: '#64748B',
  },
  messageBody: {
    fontSize: 9.5,
    lineHeight: 1.5,
    color: '#1E293B',
  },
  telemetry: {
    marginTop: 5,
    fontSize: 7.5,
    color: '#64748B',
  },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 8,
    color: '#94A3B8',
    borderTopWidth: 0.5,
    borderTopColor: '#E2E8F0',
    paddingTop: 6,
  },
});

function ChatTranscriptPdfDocument({ detail }: { detail: AdminChatDetailResponse }) {
  const { conversation, messages } = detail;

  return (
    <Document title={`Chat Transcript ${conversation.visitorLabel}`}>
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.header}>
          <Text style={styles.title}>Portfolio Chatbot Transcript</Text>
          <Text style={styles.subtitle}>
            Abhishek Garg Portfolio · Exported {new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC
          </Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Visitor</Text>
            <Text style={styles.metaValue}>
              {conversation.visitorLabel} ({conversation.countryCode} · {conversation.device})
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Status &amp; Rating</Text>
            <Text style={styles.metaValue}>
              {conversation.status.toUpperCase()}
              {conversation.rating ? ` · ${conversation.rating}/5` : ''}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Started At</Text>
            <Text style={styles.metaValue}>{conversation.startedAt.slice(0, 19).replace('T', ' ')} UTC</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Page &amp; IP Hash</Text>
            <Text style={styles.metaValue}>
              {conversation.pageUrl} · {conversation.ipHashPrefix}
            </Text>
          </View>
        </View>

        {conversation.summary ? (
          <View style={styles.summaryBox}>
            <Text style={styles.summaryTitle}>AI Summary</Text>
            <Text style={styles.summaryText}>{conversation.summary}</Text>
          </View>
        ) : null}

        <Text style={styles.sectionHeading}>Messages ({messages.length})</Text>

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const telemetryParts = [
            msg.provider ? `Provider: ${msg.provider}` : '',
            msg.model ? `Model: ${msg.model}` : '',
            msg.latencyMs ? `${msg.latencyMs}ms` : '',
            msg.tokensIn || msg.tokensOut ? `Tokens: ${msg.tokensIn ?? 0} in / ${msg.tokensOut ?? 0} out` : '',
            msg.feedback ? `Feedback: ${msg.feedback === 'up' ? 'Helpful' : 'Not helpful'}` : '',
            msg.sourcesUsed.length > 0
              ? `Sources: ${msg.sourcesUsed.map((s) => `${s.section}:${s.title}`).join(', ').slice(0, 140)}`
              : '',
          ].filter(Boolean);

          return (
            <View
              key={msg.id}
              style={[styles.messageBlock, isUser ? styles.userBlock : styles.assistantBlock]}
              wrap={false}
            >
              <View style={styles.messageHeader}>
                <Text style={styles.roleLabel}>{isUser ? 'Visitor' : 'Assistant'}</Text>
                <Text style={styles.timestamp}>{msg.createdAt.slice(0, 19).replace('T', ' ')} UTC</Text>
              </View>
              <Text style={styles.messageBody}>{msg.content || '(rich UI block)'}</Text>
              {telemetryParts.length > 0 ? (
                <Text style={styles.telemetry}>{telemetryParts.join('  ·  ')}</Text>
              ) : null}
            </View>
          );
        })}

        <View style={styles.footer} fixed>
          <Text>Conversation ID: {conversation.id}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/**
 * Renders a formatted chat transcript PDF strictly on the server via @react-pdf/renderer.
 */
export async function renderChatTranscriptPdf(detail: AdminChatDetailResponse): Promise<Buffer> {
  const element = React.createElement(ChatTranscriptPdfDocument, {
    detail,
  }) as unknown as React.ReactElement<DocumentProps>;
  const buf = await renderToBuffer(element);
  return Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
}
