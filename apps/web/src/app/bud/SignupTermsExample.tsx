'use client';

import { useState } from 'react';
import { text } from '@bud-design/tokens';
import { Accordion } from '@/components/bud/Select/Accordion';
import { Checkbox } from '@/components/bud/Select/Checkbox';
import {
  marketingTerms,
  privacyTerms,
  serviceTerms,
  type TermsArticle,
} from './SignupTermsContent';
import * as styles from './SignupTermsExample.css';

const terms = [
  {
    value: 'service',
    title: '서비스 이용약관',
    required: true,
    articles: serviceTerms,
  },
  {
    value: 'privacy',
    title: '개인정보 처리방침',
    required: true,
    articles: privacyTerms,
  },
  {
    value: 'marketing',
    title: '마케팅 정보 수신',
    required: false,
    articles: marketingTerms,
  },
] as const;

type TermsValue = (typeof terms)[number]['value'];

function TermsDocument({
  title,
  articles,
}: {
  title: string;
  articles: readonly TermsArticle[];
}) {
  return (
    <div className={styles.documentFrame}>
      <div
        className={styles.documentScroll}
        role='region'
        aria-label={`${title} 본문`}
        tabIndex={0}
      >
        <div className={styles.articles}>
          {articles.map((article) => (
            <div key={article.title ?? 'introduction'}>
              {article.title && (
                <h6 className={styles.articleTitle}>{article.title}</h6>
              )}
              {article.blocks.map((block) => {
                if (typeof block === 'string')
                  return <p key={block}>{block}</p>;
                const List = block.type === 'ordered' ? 'ol' : 'ul';

                return (
                  <List
                    key={block.items[0]?.text}
                    className={
                      block.type === 'ordered'
                        ? styles.numbered
                        : styles.bulleted
                    }
                  >
                    {block.items.map(({ text: item, notes }) => (
                      <li key={item}>
                        {item}
                        {notes && (
                          <ul className={styles.bulleted}>
                            {notes.map((note) => (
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
  );
}

export function SignupTermsExample() {
  const [consents, setConsents] = useState<Record<TermsValue, boolean>>({
    service: false,
    privacy: false,
    marketing: false,
  });

  return (
    <div className={styles.root}>
      <div className={styles.stack}>
        <div className={styles.agreeAll}>
          <Checkbox
            preset='agreement'
            checked={terms.every(({ value }) => consents[value])}
            onCheckedChange={(next) =>
              setConsents({ service: next, privacy: next, marketing: next })
            }
            label={
              <span className={`${text.header.h5} ${styles.agreeAllText}`}>
                전체 동의하기
              </span>
            }
          />
        </div>
        <Accordion
          mode='multiple'
          plainLayout='terms'
          headingLevel={5}
          defaultValue={['service']}
          items={terms.map(({ value, title, required, articles }) => ({
            value,
            title,
            metadata: required ? '(필수)' : '(선택)',
            renderTermsLabel: (label) => (
              <Checkbox
                preset='agreement'
                label={label}
                aria-label={`${title} 동의 (${required ? '필수' : '선택'})`}
                checked={consents[value]}
                onCheckedChange={(next) =>
                  setConsents((current) => ({ ...current, [value]: next }))
                }
              />
            ),
            content: <TermsDocument title={title} articles={articles} />,
          }))}
        />
      </div>
    </div>
  );
}
