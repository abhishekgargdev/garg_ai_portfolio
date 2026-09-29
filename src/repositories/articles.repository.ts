import { connectDB } from '@/lib/db';
import { calculateReadingTime } from '@/lib/articles';
import { ArticleModel, type ArticleDocument } from '@/models/article.model';
import type { ArticleData } from '@/types/articles';

function mapDocToDto(doc: ArticleDocument): ArticleData {
  const contentMarkdown = doc.contentMarkdown ?? '';
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    excerpt: doc.excerpt,
    coverImage: doc.coverImage ?? '',
    contentMarkdown,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    category: doc.category || 'AI & LLM Engineering',
    readingTime:
      typeof doc.readingTime === 'number' && doc.readingTime > 0
        ? doc.readingTime
        : calculateReadingTime(contentMarkdown),
    publishedAt:
      doc.publishedAt instanceof Date
        ? doc.publishedAt.toISOString()
        : typeof doc.publishedAt === 'string' && doc.publishedAt.trim()
          ? doc.publishedAt
          : doc.createdAt instanceof Date
            ? doc.createdAt.toISOString()
            : new Date().toISOString(),
    status: doc.status === 'draft' ? 'draft' : 'published',
    linkedinUrl: doc.linkedinUrl ?? null,
    seo: {
      title: doc.seo?.title ?? '',
      description: doc.seo?.description ?? '',
      ogImage: doc.seo?.ogImage ?? '',
    },
    relatedArticles: Array.isArray(doc.relatedArticles) ? doc.relatedArticles : [],
    views: typeof doc.views === 'number' && doc.views >= 0 ? doc.views : 0,
  };
}

export const articlesRepository = {
  /**
   * Lists all published, visible articles sorted newest-first.
   */
  async listPublished(): Promise<ArticleData[]> {
    await connectDB();

    const docs = await ArticleModel.find({
      status: 'published',
      visible: true,
    })
      .sort({ publishedAt: -1, createdAt: -1 })
      .lean<ArticleDocument[]>();

    return docs.map(mapDocToDto);
  },

  /**
   * Finds a single published article by its unique slug.
   */
  async findPublishedBySlug(slug: string): Promise<ArticleData | null> {
    await connectDB();

    const doc = await ArticleModel.findOne({
      slug: slug.toLowerCase(),
      status: 'published',
      visible: true,
    }).lean<ArticleDocument | null>();

    return doc ? mapDocToDto(doc) : null;
  },

  /**
   * Atomically increments the views counter for a published article.
   */
  async incrementViews(slug: string): Promise<void> {
    await connectDB();
    await ArticleModel.updateOne(
      { slug: slug.toLowerCase(), status: 'published', visible: true },
      { $inc: { views: 1 } },
    );
  },
};
