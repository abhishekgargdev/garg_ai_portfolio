import { connectDB } from '@/lib/db';
import { JourneyItemModel, type JourneyItemDocument } from '@/models/journey.model';
import type { JourneyItemData, JourneyMilestoneTypeValue } from '@/types/journey';

function mapDocToDto(doc: JourneyItemDocument): JourneyItemData {
  return {
    id: String(doc._id),
    period: doc.period,
    title: doc.title,
    story: doc.story,
    milestoneType: doc.milestoneType,
    image: doc.image
      ? {
          url: doc.image.url,
          publicId: doc.image.publicId ?? '',
          alt: doc.image.alt,
          caption: doc.image.caption ?? '',
        }
      : null,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    order: typeof doc.order === 'number' ? doc.order : 0,
  };
}

export const journeyRepository = {
  /**
   * Lists published and visible Journey milestones sorted by explicit `order` ascending.
   */
  async listPublished(milestoneType?: JourneyMilestoneTypeValue): Promise<JourneyItemData[]> {
    await connectDB();

    const filter: Record<string, unknown> = {
      status: 'published',
      visible: true,
    };
    if (milestoneType) {
      filter.milestoneType = milestoneType;
    }

    const docs = await JourneyItemModel.find(filter)
      .sort({ order: 1, createdAt: 1 })
      .lean<JourneyItemDocument[]>();

    return docs.map(mapDocToDto);
  },
};
