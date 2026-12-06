import {BrowserRouter as Router, Routes, Route} from 'react-router-dom';
import Home from './components/Home';
import Profile from './components/Profile';
import Header from './components/Header';
import Footer from './components/Footer';
import {DesignSystem} from './design-system';

function App() {
  return (
    <Router>
      <DesignSystem>
        <div className="min-h-screen flex flex-col">
          <Header />
          <main className="flex flex-grow flex-col">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/profiles/:id" element={<Profile />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </DesignSystem>
    </Router>
  );
}

export default App;
