import { forwardRef } from 'react';
import { VirtuosoGrid } from 'react-virtuoso';
import SessionTile from './SessionTile.jsx';

const GridList = forwardRef(function GridList({ children, ...props }, ref) {
  return (
    <div
      ref={ref}
      {...props}
      data-proctor="1"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pr-1"
    >
      {children}
    </div>
  );
});

const GridItem = ({ children, ...props }) => (
  <div {...props} data-proctor="1" className="min-w-0">
    {children}
  </div>
);

export default function SessionGrid({ sessions, pulsingIds, onSelectSession }) {
  if (sessions.length === 0) {
    return (
      <div
        data-proctor="1"
        className="rounded-xl border border-slate-700 bg-[#1E293B] p-8 text-center text-sm text-slate-400"
      >
        No matching candidate sessions in this exam yet.
      </div>
    );
  }

  return (
    <div data-proctor="1" className="h-[520px] w-full">
      <VirtuosoGrid
        totalCount={sessions.length}
        components={{ List: GridList, Item: GridItem }}
        itemContent={(index) => {
          const session = sessions[index];
          const sid = session.id || session._id;
          return (
            <SessionTile
              session={session}
              isPulsing={pulsingIds.has(sid)}
              onSelect={onSelectSession}
            />
          );
        }}
      />
    </div>
  );
}
