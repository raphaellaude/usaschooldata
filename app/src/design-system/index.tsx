import {useState} from 'react';
import type {ReactNode} from 'react';
import {Heading, Theme} from '@radix-ui/themes';
import {Link1Icon} from '@radix-ui/react-icons';
import {cssFill} from './charts';

export {
  Badge,
  Box,
  Button,
  Callout,
  Card,
  Checkbox,
  Flex,
  Heading,
  IconButton,
  Link,
  SegmentedControl,
  Select,
  Separator,
  Slider,
  Spinner,
  Table,
  Text,
  TextField,
} from '@radix-ui/themes';

export function DesignSystem({children}: {children: ReactNode}) {
  return (
    <Theme accentColor="gray" grayColor="gray" radius="none" panelBackground="solid">
      {children}
    </Theme>
  );
}

export function SectionHeading({id, children}: {id: string; children: ReactNode}) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    window.location.hash = id;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Heading
      as="h3"
      size="5"
      weight="medium"
      className="group -mx-6 mb-6 border-t border-rule px-6 pt-3 sm:mx-0 sm:px-0"
    >
      <a
        href={`#${id}`}
        className="inline-flex items-center gap-2"
        onClick={e => {
          e.preventDefault();
          copyLink();
        }}
      >
        {children}
        <Link1Icon
          className={`h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100 ${copied ? 'text-success' : ''}`}
        />
      </a>
    </Heading>
  );
}

export function Legend({items}: {items: {label: string; color: string}[]}) {
  return (
    <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
      {items.map(({label, color}) => (
        <div key={label} className="flex items-center gap-2">
          <span className="h-3 w-3" style={{background: cssFill(color)}} />
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
