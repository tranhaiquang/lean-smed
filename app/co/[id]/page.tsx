'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { CoDetail } from '@/components/CoDetail';

export default function ChangeoverDetailPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params?.id || '');
  return <CoDetail id={id} />;
}
