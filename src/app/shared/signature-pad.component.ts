import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild } from '@angular/core';

@Component({ selector: 'app-signature-pad', template: `<div class="pad"><canvas #canvas (pointerdown)="start($event)" (pointermove)="move($event)" (pointerup)="stop()" (pointerleave)="stop()"></canvas><button type="button" (click)="clear()">ล้างลายเซ็น</button></div>`, styles: [`.pad{position:relative}.pad canvas{display:block;width:100%;height:190px;border:1.5px dashed #b6c2d0;border-radius:12px;background:#fbfcfe;touch-action:none;cursor:crosshair}.pad button{position:absolute;right:10px;top:10px;border:1px solid #d5dde7;border-radius:8px;padding:7px 10px;background:white;color:#53657b}`] })
export class SignaturePadComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;
  @Input() initialValue = '';
  @Output() signed = new EventEmitter<boolean>();
  @Output() signatureChange = new EventEmitter<string>();
  private ctx!: CanvasRenderingContext2D;
  private drawing = false;
  private hasSignature = false;
  private readonly resizeListener = () => this.resize(true);

  ngAfterViewInit(): void { this.resize(false, this.initialValue); window.addEventListener('resize', this.resizeListener); }
  ngOnDestroy(): void { window.removeEventListener('resize', this.resizeListener); }
  start(event: PointerEvent): void { this.drawing = true; this.ctx.beginPath(); const point = this.point(event); this.ctx.moveTo(point.x, point.y); event.currentTarget && (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }
  move(event: PointerEvent): void { if (!this.drawing) return; const point = this.point(event); this.ctx.lineTo(point.x, point.y); this.ctx.stroke(); this.hasSignature = true; this.signed.emit(true); }
  stop(): void {
    if (!this.drawing) return;
    this.drawing = false;
    if (!this.hasSignature) return;
    const value = this.canvasRef.nativeElement.toDataURL('image/png');
    this.signatureChange.emit(value);
  }
  clear(): void { const canvas = this.canvasRef.nativeElement; this.ctx.clearRect(0, 0, canvas.width, canvas.height); this.hasSignature = false; this.signed.emit(false); this.signatureChange.emit(''); }
  private resize(preserve = true, source = ''): void {
    const canvas = this.canvasRef.nativeElement;
    const previous = source || (preserve && this.hasSignature && canvas.width ? canvas.toDataURL('image/png') : '');
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * ratio;
    canvas.height = rect.height * ratio;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#101b2c';
    if (previous) {
      const image = new Image();
      image.onload = () => { this.ctx.drawImage(image, 0, 0, rect.width, rect.height); this.hasSignature = true; this.signed.emit(true); };
      image.src = previous;
    }
  }
  private point(event: PointerEvent): { x: number; y: number } { const rect = this.canvasRef.nativeElement.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top }; }
}
