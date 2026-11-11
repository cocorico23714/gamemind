import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './analytics';

class Boundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Something went wrong / Une erreur est survenue</h1>
          <p style={{ marginTop: 8, opacity: 0.7 }}>{this.state.error.message}</p>
          <button style={{ marginTop: 16, padding: '8px 14px', border: '1px solid currentColor', borderRadius: 6 }} onClick={() => location.reload()}>
            Reload / Recharger
          </button>
        </div>
      );
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Boundary>
      <App />
    </Boundary>
  </React.StrictMode>,
);
