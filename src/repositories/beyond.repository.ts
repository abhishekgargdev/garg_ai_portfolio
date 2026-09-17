import { connectDB } from '@/lib/db';
import { BeyondItemModel, type BeyondItemDocument } from '@/models/beyond.model';
import type { BeyondItemData, BeyondListQuery } from '@/types/beyond';

function mapDocToDto(doc: BeyondItemDocument): BeyondItemData {
  return {
    id: String(doc._id),
    category: doc.category,
    title: doc.title,
    description: doc.description,
    images: Array.isArray(doc.images)
      ? doc.images.map((img) => ({
          url: img.url,
          publicId: img.publicId ?? '',
          alt: img.alt,
          caption: img.caption ?? '',
          aspectRatio: img.aspectRatio ?? 'landscape',
        }))
      : [],
    link: doc.link ?? '',
    featured: Boolean(doc.featured),
    order: typeof doc.order === 'number' ? doc.order : 0,
  };
}

export const beyondRepository = {
  /**
   * Lists published and visible Beyond the Code items, prioritizing featured entries then order.
   */
  async listPublished(query: BeyondListQuery = {}): Promise<BeyondItemData[]> {
    await connectDB();

    const filter: Record<string, unknown> = {
      status: 'published',
      visible: true,
    };
    if (query.category) {
      filter.category = query.category;
    }
    if (typeof query.featured === 'boolean') {
      filter.featured = query.featured;
    }

    const docs = await BeyondItemModel.find(filter)
      .sort({ featured: -1, order: 1, createdAt: 1 })
      .lean<BeyondItemDocument[]>();

    return docs.map(mapDocToDto);
  },
};
