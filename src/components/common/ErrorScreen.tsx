import React from 'react';

import { ErrorState, type ErrorStateProps } from '@/src/components/common/ErrorState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';

interface ErrorScreenProps extends ErrorStateProps {
  title: string;
}

/** Error que ocupa toda la pantalla: conserva el título y el botón de volver. */
export function ErrorScreen({ title, ...error }: ErrorScreenProps) {
  return (
    <ScreenContainer scrollable={false} padded={false}>
      <PageHeader title={title} showBack />
      <ErrorState {...error} />
    </ScreenContainer>
  );
}
