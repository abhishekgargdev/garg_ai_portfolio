'use client';

import React from 'react';
import type { DocumentProps } from '@react-pdf/renderer';
import { API_ROUTES } from '@/constants/routes';
import type { ResumeCountryCode } from '@/constants/resume';
import { http } from '@/lib/http';
import { ResumePdfDocument } from '@/lib/resume/pdf-document';
import type { ResumeSelectedContent, ResumeStyleConfig } from '@/types/resume';

export interface ClientResumeDocumentData {
  content: ResumeSelectedContent;
  style: ResumeStyleConfig;
  country: ResumeCountryCode;
  filename: string;
}

/**
 * Generates and downloads a PDF resume directly in the browser via `@react-pdf/renderer`.
 * When `initialData` is provided (from SSR on Home / Resume pages), zero backend API call
 * is made. Otherwise fetches the lightweight JSON structure (`?format=data`) and renders
 * the PDF client-side.
 */
export async function downloadResumePdfClient(
  initialData?: ClientResumeDocumentData | null,
): Promise<string> {
  let payload = initialData ?? null;
  if (!payload) {
    const res = await http.get<ClientResumeDocumentData>(
      `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=data`,
    );
    payload = res.data;
  }

  if (!payload?.content) {
    throw new Error('Resume data is unavailable.');
  }

  const { pdf } = await import('@react-pdf/renderer');
  const element = React.createElement(ResumePdfDocument, {
    content: payload.content,
    styleConfig: payload.style,
    country: payload.country,
  }) as unknown as React.ReactElement<DocumentProps>;

  const blob = await pdf(element).toBlob();
  const filename = payload.filename || 'Abhishek-Garg-Resume.pdf';
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_500);

  return filename;
}
