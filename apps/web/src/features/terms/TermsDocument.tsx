import { radius, text } from '@bud-design/tokens';
import { Card } from '@/components/bud/Card/Card';
import type { TermsArticle } from './termsArticles';

/** 스크롤되는 약관 본문. Accordion과 같은 폭(40rem)에서 PC 모양으로 바뀐다. */
export function TermsDocument({
  title,
  articles,
  headingLevel,
}: {
  title: string;
  articles: readonly TermsArticle[];
  headingLevel: 3 | 6;
}) {
  const Heading = `h${headingLevel}` as const;

  return (
    <Card
      surface='outline'
      className={`has-focus-visible:outline-[1.5px] has-focus-visible:-outline-offset-2 has-focus-visible:outline-(--bud-color-border-focus) ${radius['2xl']}`}
    >
      <div className='pr-[0.5rem] @min-[40rem]:pr-[0.75rem]'>
        <div
          className='max-h-[22.6875rem] overflow-y-auto overscroll-y-contain py-[1rem] pr-[0.5rem] pl-[1rem] outline-none @min-[40rem]:max-h-[20.875rem] @min-[40rem]:py-[1.25rem] @min-[40rem]:pl-[1.25rem] [&::-webkit-scrollbar]:w-[0.375rem] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-(--bud-color-icon-default) [&::-webkit-scrollbar-track]:my-[1rem]'
          role='region'
          aria-label={`${title} 본문`}
          tabIndex={0}
        >
          <div
            className={`flex flex-col gap-[1.25rem] @min-[40rem]:gap-[2.5rem] @min-[40rem]:text-(length:--bud-typography-body-body1-regular-size)/(--bud-typography-body-body1-regular-line-height) ${text.caption.caption1.regular}`}
          >
            {articles.map((article) => (
              <div key={article.title ?? 'introduction'}>
                {article.title && (
                  <Heading
                    className={`@min-[40rem]:text-(length:--bud-typography-header-h4-size)/(--bud-typography-header-h4-line-height) @min-[40rem]:font-(--bud-typography-header-h4-weight) ${text.caption.caption1.semibold}`}
                  >
                    {article.title}
                  </Heading>
                )}
                {article.blocks.map((block) => {
                  if (typeof block === 'string')
                    return <p key={block}>{block}</p>;
                  const List = block.type === 'ordered' ? 'ol' : 'ul';

                  return (
                    <List
                      key={block.items[0]?.text}
                      className={`pl-[1.25em] ${block.type === 'ordered' ? 'list-decimal' : 'list-disc'}`}
                    >
                      {block.items.map((item) => (
                        <li key={item.text}>
                          {item.text}
                          {item.notes && (
                            <ul className='list-disc pl-[1.25em]'>
                              {item.notes.map((note) => (
                                <li key={note}>{note}</li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </List>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}
