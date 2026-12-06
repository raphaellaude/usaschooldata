import React, {useState} from 'react';
import {CopyIcon, CheckIcon, CodeIcon} from '@radix-ui/react-icons';
import Papa from 'papaparse';
import {Button} from '../design-system';

interface CopyableWrapperProps {
  children: React.ReactNode;
  data: unknown[];
  filename?: string;
  className?: string;
  sql?: string;
}

export default function CopyableWrapper({
  children,
  data,
  filename = 'data',
  className = '',
  sql,
}: CopyableWrapperProps) {
  const [copied, setCopied] = useState<'csv' | 'sql' | null>(null);
  const [showSQL, setShowSQL] = useState(false);

  const handleCopy = async (kind: 'csv' | 'sql') => {
    try {
      await navigator.clipboard.writeText(kind === 'sql' ? sql || '' : Papa.unparse(data));
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch (err) {
      console.error('Failed to copy data:', err);
    }
  };

  return (
    <div className={`relative group ${className}`}>
      {children}
      {sql && showSQL && (
        <div className="relative mt-4">
          <pre className="max-h-96 overflow-auto border border-rule bg-white p-4 pt-12 font-mono text-xs text-ink">
            {sql}
          </pre>
          <Button
            variant="outline"
            size="1"
            onClick={() => handleCopy('sql')}
            className="absolute top-2 right-2 bg-white"
            title="Copy SQL"
          >
            {copied === 'sql' ? (
              <>
                <CheckIcon className="h-3 w-3" />
                Copied
              </>
            ) : (
              <>
                <CopyIcon className="h-3 w-3" />
                Copy SQL
              </>
            )}
          </Button>
        </div>
      )}
      <div className="absolute top-0 right-0 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {sql && (
          <Button
            variant="outline"
            size="1"
            onClick={() => setShowSQL(!showSQL)}
            className="bg-white"
            title={showSQL ? 'Hide SQL' : `Show the SQL behind ${filename}`}
          >
            <CodeIcon className="h-3 w-3" />
            {showSQL ? 'Hide SQL' : 'SQL'}
          </Button>
        )}
        <Button
          variant="outline"
          size="1"
          onClick={() => handleCopy('csv')}
          className="bg-white"
          title={`Copy ${filename} as CSV`}
        >
          {copied === 'csv' ? (
            <>
              <CheckIcon className="h-3 w-3" />
              Copied
            </>
          ) : (
            <>
              <CopyIcon className="h-3 w-3" />
              Copy CSV
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
