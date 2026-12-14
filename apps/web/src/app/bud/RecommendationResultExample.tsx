'use client';

import type { ReactNode } from 'react';
import { color, text } from '@bud-design/tokens';
import { LightbulbIcon } from '@/components/bud/Icons';
import { Accordion } from '@/components/bud/Select/Accordion';
import { Icon } from '@/components/ui/icon';
import * as styles from './RecommendationResultExample.css';

const jobs = [
  { value: 'brand-marketing', title: '브랜드 마케팅' },
  { value: 'information-security', title: '정보보안/네트워크인프라' },
  { value: 'purchasing', title: '구매/SCM' },
] as const;

const exampleDescription = '내용'.repeat(48);
const exampleTip = '내용'.repeat(16);
const exampleList = ['first', 'second', 'third'] as const;

function ResultDetail({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.detail}>
      <p className={`${text.caption.caption1.bold} ${color.text.secondary}`}>
        {title}
      </p>
      {children}
    </div>
  );
}

function ResultDetailList() {
  return (
    <ul role='list' className={styles.detailList}>
      {exampleList.map((item) => (
        <li key={item}>내용내용내용</li>
      ))}
    </ul>
  );
}

function JobDetails() {
  return (
    <div className={styles.details}>
      <ResultDetail title='직무 소개'>
        <p>{exampleDescription}</p>
      </ResultDetail>
      <ResultDetail title='핵심 스킬'>
        <ResultDetailList />
      </ResultDetail>
      <ResultDetail title='추천 활동'>
        <ResultDetailList />
      </ResultDetail>
    </div>
  );
}

function CompanyDetails() {
  return (
    <div className={styles.details}>
      <ResultDetail title='특징'>
        <p>
          {exampleDescription}
          <span className={styles.wideCopy}>{exampleDescription}</span>
        </p>
      </ResultDetail>
      <div className={styles.tip}>
        <Icon
          svg={<LightbulbIcon focusable={false} />}
          aria-hidden='true'
          className={styles.tipIcon}
        />
        <p>
          {exampleTip}
          <span className={styles.wideCopy}>{exampleTip}</span>
        </p>
      </div>
    </div>
  );
}

const groupTitle = `${text.caption.caption1.bold} ${color.text.primary}`;

export function RecommendationResultExample() {
  return (
    <div className={styles.root}>
      <div className={styles.groups}>
        <div className={styles.group}>
          <h5 className={groupTitle}>OOO님께 딱 맞는 직무</h5>
          <Accordion
            appearance='resultCard'
            mode='multiple'
            defaultValue={['brand-marketing']}
            headingLevel={6}
            items={jobs.map((job) => ({
              ...job,
              metadata: '적합도 {NN}%',
              leading: <span className={styles.jobArtwork} />,
              content: <JobDetails />,
            }))}
          />
        </div>
        <div className={styles.group}>
          <h5 className={groupTitle}>OOO님께 딱 맞는 기업 형태</h5>
          <Accordion
            appearance='resultCard'
            mode='multiple'
            defaultValue={['foreign-company']}
            headingLevel={6}
            items={[
              {
                value: 'foreign-company',
                title: '외국계',
                leading: <span className={styles.companyArtwork} />,
                content: <CompanyDetails />,
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
