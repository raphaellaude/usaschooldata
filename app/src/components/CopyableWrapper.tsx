import React, {useState} from 'react';
import {CopyIcon, CheckIcon, CodeIcon} from '@radix-ui/react-icons';
import Papa from 'papaparse';
import Button from './ui/Button';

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
          <pre className="max-h-96 overflow-auto rounded-lg border border-gray-200 bg-gray-50 p-4 pt-12 text-xs text-gray-800">
            {sql}
          </pre>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleCopy('sql')}
            className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm shadow-sm"
            title="Copy SQL"
          >
            {copied === 'sql' ? (
              <>
                <CheckIcon className="h-3 w-3 mr-1" />
                Copied
              </>
            ) : (
              <>
                <CopyIcon className="h-3 w-3 mr-1" />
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
            size="sm"
            onClick={() => setShowSQL(!showSQL)}
            className="bg-white/90 backdrop-blur-sm shadow-sm"
            title={showSQL ? 'Hide SQL' : `Show the SQL behind ${filename}`}
          >
            <CodeIcon className="h-3 w-3 mr-1" />
            {showSQL ? 'Hide SQL' : 'SQL'}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleCopy('csv')}
          className="bg-white/90 backdrop-blur-sm shadow-sm"
          title={`Copy ${filename} as CSV`}
        >
          {copied === 'csv' ? (
            <>
              <CheckIcon className="h-3 w-3 mr-1" />
              Copied
            </>
          ) : (
            <>
              <CopyIcon className="h-3 w-3 mr-1" />
              Copy CSV
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
