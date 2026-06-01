import time
from datetime import datetime
import threading
from tkinter import *
from tkinter import messagebox
import winsound  # Built-in Windows library for sound


def set_alarm():
    # Get the time string entered by the user
    alarm_time = f"{hour.get()}:{minute.get()}:{second.get()}"
    alarm_msg = message.get()

    if not alarm_msg.strip():
        alarm_msg = "Time's up!"

    # Run the alarm loop in a separate thread so the GUI doesn't freeze
    alarm_thread = threading.Thread(
        target=alarm_logic, args=(alarm_time, alarm_msg)
    )
    alarm_thread.daemon = True
    alarm_thread.start()

    messagebox.showinfo("Alarm Set", f"Alarm set successfully for {alarm_time}")


def alarm_logic(alarm_time, alarm_msg):
    while True:
        # Check current time every second
        time.sleep(1)
        current_time = datetime.now().strftime("%H:%M:%S")

        if current_time == alarm_time:
            # Play a system beep sound (Frequency: 2500Hz, Duration: 1000ms)
            # This loops 3 times
            for _ in range(3):
                winsound.Beep(2500, 1000)

            # Show the custom message popup
            messagebox.showinfo("Alarm Triggered", alarm_msg)
            break


# --- GUI Setup ---
root = Tk()
root.title("Python Alarm Clock")
root.geometry("400x250")
root.resizable(False, False)

# Labels & Variables
Label(
    root, text="Set Time (24-Hour Format)", font=("Helvetica", 12, "bold")
).pack(pady=10)

# Time Selection Frame
frame = Frame(root)
frame.pack()

hour = StringVar(root, "00")
minute = StringVar(root, "00")
second = StringVar(root, "00")

# Creating dropdown options for Hours, Minutes, Seconds
hours_list = [f"{i:02d}" for i in range(24)]
mins_secs_list = [f"{i:02d}" for i in range(60)]

OptionMenu(frame, hour, *hours_list).pack(side=LEFT)
Label(frame, text=" : ").pack(side=LEFT)
OptionMenu(frame, minute, *mins_secs_list).pack(side=LEFT)
Label(frame, text=" : ").pack(side=LEFT)
OptionMenu(frame, second, *mins_secs_list).pack(side=LEFT)

# Message Input
Label(root, text="Alarm Message:", font=("Helvetica", 10)).pack(pady=10)
message = Entry(root, width=40)
message.pack()

# Set Alarm Button
Button(
    root,
    text="Set Alarm",
    font=("Helvetica", 11, "bold"),
    fg="white",
    bg="#2c3e50",
    command=set_alarm,
).pack(pady=20)

root.mainloop()