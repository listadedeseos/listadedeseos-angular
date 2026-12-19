import { WishListComponent } from './wish-list.component';

// The deadline is the END of its day: the list stays live all day and only reads "Finalizado" after it.
describe('WishListComponent.counterText', () => {
  it('still counts down at noon on the deadline day', () => {
    const text = WishListComponent.counterText('2027-03-10', new Date('2027-03-10T12:00:00'));
    expect(text).not.toBe('Finalizado');
    expect(text).toContain('h');
  });

  it('still counts down one second before midnight of the deadline day', () => {
    const text = WishListComponent.counterText('2027-03-10', new Date('2027-03-10T23:59:58'));
    expect(text).not.toBe('Finalizado');
  });

  it('reads Finalizado once the deadline day has passed', () => {
    expect(WishListComponent.counterText('2027-03-10', new Date('2027-03-11T00:30:00'))).toBe('Finalizado');
  });
});
