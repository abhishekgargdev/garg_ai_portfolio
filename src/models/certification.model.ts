import mongoose, { type Model } from 'mongoose';
import sampleCertificationsRaw from '@/data/samples/certifications.json';
import { certificationItemSchema } from '@/lib/validators/credentials';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { CertificationItemData } from '@/types/credentials';

export interface CertificationItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  issuer: string;
  issuerLogo: string;
  issueDate: Date;
  expiryDate: Date | null;
  credentialId: string;
  credentialUrl: string;
  image: string;
  skills: string[];
}

const certificationMongooseSchema = createPortfolioSchema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    issuer: { type: String, required: true, trim: true, maxlength: 100, index: true },
    issuerLogo: { type: String, default: '', trim: true },
    issueDate: { type: Date, required: true, index: true },
    expiryDate: { type: Date, default: null },
    credentialId: { type: String, default: '', trim: true, maxlength: 120 },
    credentialUrl: { type: String, default: '', trim: true },
    image: { type: String, default: '', trim: true },
    skills: { type: [String], default: [] },
  },
  { collection: 'certification_items' },
);

certificationMongooseSchema.index({ status: 1, visible: 1, issuer: 1, issueDate: -1 });

export const DEFAULT_CERTIFICATION_ITEMS: CertificationItemData[] = (
  sampleCertificationsRaw as unknown[]
).reduce<CertificationItemData[]>((acc, raw) => {
  const parsed = certificationItemSchema.safeParse(raw);
  if (parsed.success) acc.push(parsed.data);
  return acc;
}, []);

export const CertificationItemModel: Model<CertificationItemDocument> =
  (mongoose.models.CertificationItem as Model<CertificationItemDocument>) ||
  mongoose.model<CertificationItemDocument>('CertificationItem', certificationMongooseSchema);
