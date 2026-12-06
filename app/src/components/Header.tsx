import {useState} from 'react';
import type {FormEvent} from 'react';
import {Link, useNavigate, useLocation} from 'react-router-dom';
import {Button, TextField} from '../design-system';

const COMPOSITION = [
  'flex-[5] bg-white',
  'flex-[1] bg-red',
  'flex-[8] bg-white',
  'flex-[2] bg-yellow',
  'flex-[1] bg-white',
  'flex-[3] bg-blue',
  'flex-[6] bg-white',
];

export default function Header() {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  // Only show search bar on profile pages
  const showSearchBar = location.pathname.startsWith('/profiles/');

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="border-b border-rule bg-white">
      <div className="flex h-2 divide-x divide-rule border-b border-rule">
        {COMPOSITION.map((block, i) => (
          <div key={i} className={block} />
        ))}
      </div>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-12">
          {/* Logo and Title */}
          <Link to="/" className="flex items-center space-x-2 hover:opacity-80 transition-opacity">
            <img src="/usaschooldata.svg" alt="USA School Data" className="h-6 w-6 brightness-0" />
            <span className="text-xl font-display font-medium text-ink">USA School Data</span>
          </Link>

          {/* Search Bar - Only on profile pages, hidden on mobile */}
          {showSearchBar && (
            <form onSubmit={handleSearch} className="hidden md:flex items-center gap-2">
              <TextField.Root
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search schools..."
                className="w-56"
              />
              <Button type="submit">Search</Button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
