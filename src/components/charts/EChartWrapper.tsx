import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as echarts from 'echarts';
import { useTheme } from '../../context/ThemeContext';

export interface EChartHandle {
  getDataURL: (pixelRatio?: number) => string | null;
  getInstance: () => echarts.ECharts | null;
}

interface EChartWrapperProps {
  option: echarts.EChartsCoreOption;
  height?: number | string;
  className?: string;
  onChartClick?: (params: unknown) => void;
}

export const EChartWrapper = forwardRef<EChartHandle, EChartWrapperProps>(
  function EChartWrapper({ option, height = 320, className = '', onChartClick }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<echarts.ECharts | null>(null);
    const clickRef = useRef(onChartClick);
    clickRef.current = onChartClick;
    const { theme } = useTheme();

    useImperativeHandle(ref, () => ({
      getDataURL: (pixelRatio = 2) => {
        if (!instanceRef.current) return null;
        return instanceRef.current.getDataURL({
          type: 'png',
          pixelRatio,
          backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
        });
      },
      getInstance: () => instanceRef.current,
    }));

    useEffect(() => {
      if (!containerRef.current) return;
      const chart = echarts.init(containerRef.current, theme === 'dark' ? 'dark' : undefined, {
        renderer: 'canvas',
      });
      instanceRef.current = chart;

      const handleClick = (params: unknown) => {
        clickRef.current?.(params);
      };
      chart.on('click', handleClick);

      const resizeObserver = new ResizeObserver(() => {
        chart.resize();
      });
      resizeObserver.observe(containerRef.current);

      return () => {
        resizeObserver.disconnect();
        chart.off('click', handleClick);
        chart.dispose();
        instanceRef.current = null;
      };
    }, [theme]);

    useEffect(() => {
      if (!instanceRef.current) return;
      const merged: echarts.EChartsCoreOption = {
        backgroundColor: 'transparent',
        ...option,
      };
      instanceRef.current.setOption(merged, { notMerge: true });
    }, [option, theme]);

    return (
      <div
        ref={containerRef}
        style={{ width: '100%', height: typeof height === 'number' ? `${height}px` : height }}
        className={className}
      />
    );
  },
);
